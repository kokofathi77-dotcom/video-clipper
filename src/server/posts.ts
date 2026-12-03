import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { campaigns, clips, posts, projects } from "@/db/schema";

export const PLATFORMS = ["tiktok", "instagram", "youtube", "other"] as const;

export const postInput = z
  .object({
    clipId: z.string().uuid().nullable(),
    campaignId: z.string().uuid().nullable(),
    platform: z.enum(PLATFORMS),
    url: z
      .string()
      .trim()
      .url("Enter the post's link")
      .max(2000)
      .refine((u) => /^https?:\/\//i.test(u), "Enter the post's link"),
    postedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
    views: z.number().int().nonnegative(),
  })
  .strict();

export const viewsInput = z.object({ id: z.string().uuid(), views: z.number().int().nonnegative() }).strict();
export const postIdInput = z.object({ id: z.string().uuid() }).strict();

export function listPosts(userId: string) {
  return db
    .select({
      id: posts.id,
      platform: posts.platform,
      url: posts.url,
      postedOn: posts.postedOn,
      views: posts.views,
      campaignId: posts.campaignId,
      campaignName: campaigns.name,
      clipHeadline: clips.headline,
    })
    .from(posts)
    .leftJoin(campaigns, and(eq(campaigns.id, posts.campaignId), eq(campaigns.userId, userId)))
    .leftJoin(clips, and(eq(clips.id, posts.clipId), eq(clips.userId, userId)))
    .where(eq(posts.userId, userId))
    .orderBy(desc(posts.postedOn), desc(posts.createdAt));
}

/** Clips the person may attach to a post: their own, best first. */
export function clipChoices(userId: string) {
  return db
    .select({ id: clips.id, headline: clips.headline, projectTitle: projects.title })
    .from(clips)
    .innerJoin(projects, and(eq(projects.id, clips.projectId), eq(projects.userId, userId)))
    .where(eq(clips.userId, userId))
    .orderBy(desc(clips.virality))
    .limit(500);
}

async function owns(table: typeof clips | typeof campaigns, userId: string, id: string | null) {
  if (!id) return true;
  const [row] = await db.select({ id: table.id }).from(table).where(and(eq(table.id, id), eq(table.userId, userId)));
  return !!row;
}

export async function createPost(userId: string, input: z.infer<typeof postInput>) {
  if (!(await owns(clips, userId, input.clipId))) throw new Error("No such clip");
  if (!(await owns(campaigns, userId, input.campaignId))) throw new Error("No such campaign");
  const id = crypto.randomUUID();
  await db.insert(posts).values({ id, userId, ...input });
  return { id };
}

export async function updateViews(userId: string, input: z.infer<typeof viewsInput>) {
  const [row] = await db
    .update(posts)
    .set({ views: input.views })
    .where(and(eq(posts.id, input.id), eq(posts.userId, userId)))
    .returning({ id: posts.id });
  return row ?? null;
}

export async function deletePost(userId: string, id: string) {
  const [row] = await db
    .delete(posts)
    .where(and(eq(posts.id, id), eq(posts.userId, userId)))
    .returning({ id: posts.id });
  return row ?? null;
}
