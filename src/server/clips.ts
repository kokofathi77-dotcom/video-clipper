import { and, desc, eq } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { db } from "@/db";
import { clips, projects } from "@/db/schema";
import type { Word } from "@/lib/moments";
import { CHUNK_SECONDS } from "./analysis";
import { keys } from "./storage";

export const CAPTION_STYLES = ["bold", "boxed", "outline", "pop", "minimal", "karaoke"] as const;

export const decideInput = z
  .object({
    id: z.string().uuid(),
    decision: z.enum(["none", "approved", "discarded"]),
  })
  .strict();

const word = z
  .object({ t: z.string().trim().min(1).max(80), s: z.number(), e: z.number() })
  .strict();

export const saveClipInput = z
  .object({
    id: z.string().uuid(),
    startSec: z.number().nonnegative(),
    endSec: z.number().positive(),
    headline: z.string().trim().max(120),
    words: z.array(word).max(2000),
    captionStyle: z.enum(CAPTION_STYLES),
    highlightCurrent: z.boolean(),
    dimPrevious: z.boolean(),
    framing: z.enum(["face", "blur", "letterbox"]),
    faceTrack: z
      .array(z.object({ t: z.number(), x: z.number().min(0).max(1) }).strict())
      .max(5000)
      .nullable(),
  })
  .strict()
  .refine((c) => c.endSec > c.startSec + 1, "The clip must end after it starts");

function parse<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function shape(clip: typeof clips.$inferSelect) {
  const { words, faceTrack, exportKey, ...rest } = clip;
  return {
    ...rest,
    words: parse<Word[]>(words, []),
    faceTrack: parse<{ t: number; x: number }[] | null>(faceTrack, null),
    hasExport: !!exportKey,
  };
}

export type Clip = ReturnType<typeof shape>;

export async function listClips(userId: string, projectId: string) {
  const rows = await db
    .select()
    .from(clips)
    .where(and(eq(clips.projectId, projectId), eq(clips.userId, userId)))
    .orderBy(desc(clips.virality), clips.startSec);
  return rows.map(shape);
}

export async function ownClip(userId: string, id: string) {
  const [clip] = await db
    .select()
    .from(clips)
    .where(and(eq(clips.id, id), eq(clips.userId, userId)));
  return clip ?? null;
}

/** The clip, its project, and the transcript around it for trimming. */
export async function getClipForEditing(userId: string, id: string) {
  const clip = await ownClip(userId, id);
  if (!clip) return null;
  const [project] = await db
    .select({
      id: projects.id,
      title: projects.title,
      durationSec: projects.durationSec,
      transcribedChunks: projects.transcribedChunks,
    })
    .from(projects)
    .where(and(eq(projects.id, clip.projectId), eq(projects.userId, userId)));
  if (!project) return null;
  const from = Math.max(0, clip.startSec - 90);
  const to = clip.endSec + 90;
  const around: Word[] = [];
  const last = Math.min(project.transcribedChunks - 1, Math.floor(to / CHUNK_SECONDS));
  for (let i = Math.floor(from / CHUNK_SECONDS); i <= last; i++) {
    const object = await env.files.get(keys.transcript(project.id, i));
    if (!object) continue;
    for (const w of (await object.json()) as Word[]) if (w.e > from && w.s < to) around.push(w);
  }
  return { clip: shape(clip), project, transcript: around };
}

export async function decideClip(userId: string, input: z.infer<typeof decideInput>) {
  const [clip] = await db
    .update(clips)
    .set({ decision: input.decision })
    .where(and(eq(clips.id, input.id), eq(clips.userId, userId)))
    .returning({ id: clips.id });
  return clip ?? null;
}

export async function saveClip(userId: string, input: z.infer<typeof saveClipInput>) {
  const { id, words, faceTrack, ...rest } = input;
  const [clip] = await db
    .update(clips)
    .set({
      ...rest,
      words: JSON.stringify(words.filter((w) => w.e > rest.startSec && w.s < rest.endSec)),
      faceTrack: faceTrack ? JSON.stringify(faceTrack) : null,
      edited: true,
    })
    .where(and(eq(clips.id, id), eq(clips.userId, userId)))
    .returning();
  return clip ? shape(clip) : null;
}

/** Stores a rendered file, replacing the clip's previous one. */
export async function storeExport(
  userId: string,
  id: string,
  body: ReadableStream | ArrayBuffer,
  contentType: string,
) {
  const clip = await ownClip(userId, id);
  if (!clip) return null;
  const key = keys.export(clip.projectId, clip.id);
  await env.files.put(key, body, { httpMetadata: { contentType } });
  await db
    .update(clips)
    .set({ exportKey: key, exportType: contentType, exportedAt: new Date().toISOString(), edited: true })
    .where(and(eq(clips.id, id), eq(clips.userId, userId)));
  return { id };
}

export async function getExport(userId: string, id: string) {
  const clip = await ownClip(userId, id);
  if (!clip?.exportKey) return null;
  const object = await env.files.get(clip.exportKey);
  return object ? { clip, object } : null;
}
