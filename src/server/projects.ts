import { and, desc, eq, sql } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { db } from "@/db";
import { campaigns, clips, posts, projects } from "@/db/schema";
import { deleteProjectFiles, keys } from "./storage";

export const VIDEO_EXTENSIONS = ["mp4", "mov", "mkv", "webm", "m4v"] as const;

export const createProjectInput = z
  .object({
    title: z.string().trim().min(1, "Give the project a title").max(200),
    brief: z.string().trim().max(20000).optional(),
    campaignId: z.string().uuid().nullish(),
    fileName: z
      .string()
      .min(1)
      .max(255)
      .refine(
        (name) =>
          (VIDEO_EXTENSIONS as readonly string[]).includes(
            name.split(".").pop()?.toLowerCase() ?? "",
          ),
        "Choose an mp4, mov, mkv, webm or m4v file",
      ),
    fileType: z.string().max(100),
    fileSize: z.number().int().positive(),
    durationSec: z.number().nonnegative().nullish(),
  })
  .strict();

export const updateProjectInput = z
  .object({
    id: z.string().uuid(),
    title: z.string().trim().min(1, "Give the project a title").max(200).optional(),
    brief: z.string().trim().max(20000).nullish(),
    campaignId: z.string().uuid().nullish(),
  })
  .strict();

export const idInput = z.object({ id: z.string().uuid() }).strict();

const listed = {
  id: projects.id,
  title: projects.title,
  durationSec: projects.durationSec,
  status: projects.status,
  sourceReady: projects.sourceReady,
  createdAt: projects.createdAt,
  clipCount: sql<number>`(select count(*) from "clips" where "clips"."project_id" = "projects"."id")`,
};

export function listProjects(userId: string) {
  return db
    .select(listed)
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.createdAt), desc(projects.id));
}

export async function getProject(userId: string, id: string) {
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)));
  return project ?? null;
}

/** A campaign of this user, or null. */
async function ownCampaign(userId: string, id: string | null | undefined) {
  if (!id) return null;
  const [campaign] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.userId, userId)));
  return campaign ?? null;
}

export async function createProject(
  userId: string,
  input: z.infer<typeof createProjectInput>,
) {
  const campaign = await ownCampaign(userId, input.campaignId);
  const id = crypto.randomUUID();
  const contentType = /^video\/[\w.+-]+$/.test(input.fileType) ? input.fileType : "video/mp4";
  const upload = await env.files.createMultipartUpload(keys.source(id), {
    httpMetadata: { contentType },
  });
  await db.insert(projects).values({
    id,
    userId,
    title: input.title,
    brief: input.brief || null,
    campaignId: campaign?.id ?? null,
    sourceName: input.fileName,
    sourceType: contentType,
    sourceSize: input.fileSize,
    durationSec: input.durationSec ?? null,
    uploadId: upload.uploadId,
  });
  return { id };
}

export async function updateProject(
  userId: string,
  { id, ...change }: z.infer<typeof updateProjectInput>,
) {
  const set: Partial<typeof projects.$inferInsert> = {};
  if (change.title !== undefined) set.title = change.title;
  if (change.brief !== undefined) set.brief = change.brief || null;
  if (change.campaignId !== undefined)
    set.campaignId = (await ownCampaign(userId, change.campaignId))?.id ?? null;
  if (!Object.keys(set).length) return getProject(userId, id);
  const [project] = await db
    .update(projects)
    .set(set)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)))
    .returning();
  return project ?? null;
}

/** Deletes the project, its clips and every file it has; posts keep their numbers but lose the clip. */
export async function deleteProject(userId: string, id: string) {
  const project = await getProject(userId, id);
  if (!project) return null;
  if (project.uploadId) {
    await env.files
      .resumeMultipartUpload(keys.source(id), project.uploadId)
      .abort()
      .catch(() => undefined);
  }
  await deleteProjectFiles(id);
  const own = and(eq(projects.id, id), eq(projects.userId, userId));
  await db.batch([
    db
      .update(posts)
      .set({ clipId: null })
      .where(
        and(
          eq(posts.userId, userId),
          sql`"posts"."clip_id" in (select "clips"."id" from "clips" where "clips"."project_id" = ${id})`,
        ),
      ),
    db.delete(clips).where(and(eq(clips.projectId, id), eq(clips.userId, userId))),
    db.delete(projects).where(own),
  ]);
  return { id };
}

/** Marks the upload complete once every part is in. */
export async function completeUpload(
  userId: string,
  id: string,
  parts: R2UploadedPart[],
) {
  const project = await getProject(userId, id);
  if (!project?.uploadId) return null;
  await env.files
    .resumeMultipartUpload(keys.source(id), project.uploadId)
    .complete(parts);
  await db
    .update(projects)
    .set({ uploadId: null, sourceReady: true })
    .where(and(eq(projects.id, id), eq(projects.userId, userId)));
  return { id };
}

/** Records how many audio chunks the page extracted, and the duration it measured. */
export async function setAudio(
  userId: string,
  id: string,
  audioChunks: number,
  durationSec: number | null,
) {
  const set: Partial<typeof projects.$inferInsert> = { audioChunks };
  if (durationSec != null) set.durationSec = durationSec;
  await db
    .update(projects)
    .set(set)
    .where(and(eq(projects.id, id), eq(projects.userId, userId)));
}

export const setAudioInput = z
  .object({
    id: z.string().uuid(),
    chunks: z.number().int().min(0).max(1000),
    durationSec: z.number().nonnegative().nullish(),
  })
  .strict();
