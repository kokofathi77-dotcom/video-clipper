import { and, eq, inArray } from "drizzle-orm";
import { env } from "cloudflare:workers";
import { db } from "@/db";
import { clips, posts, projects } from "@/db/schema";
import {
  clampScore,
  overlap,
  toSentences,
  viralityOf,
  wordsBetween,
  type Word,
} from "@/lib/moments";
import { AiError, chatJson, transcribe } from "./ai";
import { getProject } from "./projects";
import { keys } from "./storage";

/** Each audio chunk the page uploads covers this many seconds. */
export const CHUNK_SECONDS = 600;

async function fail(userId: string, id: string, message: string) {
  await db
    .update(projects)
    .set({ status: "failed", error: message })
    .where(and(eq(projects.id, id), eq(projects.userId, userId)));
}

/** Moves the project to processing and starts its transcript over. */
export async function startAnalysis(userId: string, id: string) {
  const project = await getProject(userId, id);
  if (!project) return null;
  if (!project.sourceReady) throw new Error("The video is still uploading.");
  if (project.audioChunks === 0) {
    await fail(userId, id, "This video has no audio to transcribe.");
    return { status: "failed" as const };
  }
  await db
    .update(projects)
    .set({ status: "processing", error: null, transcribedChunks: 0 })
    .where(and(eq(projects.id, id), eq(projects.userId, userId)));
  return { status: "processing" as const };
}

/** Transcribes the next chunk. Returns how many are done, or the failure. */
export async function transcribeNext(userId: string, id: string) {
  const project = await getProject(userId, id);
  if (!project) return null;
  if (project.status !== "processing") return { done: project.transcribedChunks, total: project.audioChunks, status: project.status };
  const index = project.transcribedChunks;
  if (index >= project.audioChunks)
    return { done: index, total: project.audioChunks, status: project.status };
  try {
    const audio = await env.files.get(keys.audio(id, index));
    if (!audio) throw new AiError("Part of the audio is missing. Upload the video again.");
    const offset = index * CHUNK_SECONDS;
    const words: Word[] = (await transcribe(await audio.blob()))
      .map((w) => ({
        t: String(w.word ?? "").trim(),
        s: round(Number(w.start) + offset),
        e: round(Number(w.end) + offset),
      }))
      .filter((w) => w.t && Number.isFinite(w.s) && Number.isFinite(w.e));
    await env.files.put(keys.transcript(id, index), JSON.stringify(words), {
      httpMetadata: { contentType: "application/json" },
    });
    await db
      .update(projects)
      .set({ transcribedChunks: index + 1 })
      .where(and(eq(projects.id, id), eq(projects.userId, userId)));
    return { done: index + 1, total: project.audioChunks, status: "processing" as const };
  } catch (error) {
    await fail(userId, id, messageOf(error));
    return { done: index, total: project.audioChunks, status: "failed" as const };
  }
}

export async function loadTranscript(projectId: string, chunks: number) {
  const words: Word[] = [];
  for (let i = 0; i < chunks; i++) {
    const object = await env.files.get(keys.transcript(projectId, i));
    if (object) words.push(...((await object.json()) as Word[]));
  }
  return words;
}

const SYSTEM = `You pick moments from a long video that work as standalone vertical short clips.
You get the transcript as numbered sentences with start times in seconds.
Choose up to 12 clips, each roughly 15 to 90 seconds long. A clip must start on a sentence that hooks a viewer straight away and end on a sentence that finishes a thought.
Score each clip from 0 to 100 on: hook (how strongly the first seconds grab), retention (how well it holds to the end), story (a clear setup and payoff) and shareability (how likely people are to send it on).
Write a headline of at most 8 words to show on screen, and a one-line reason for the pick.
Answer only JSON: {"clips":[{"first":<sentence number>,"last":<sentence number>,"headline":"...","reason":"...","hook":0,"retention":0,"story":0,"shareability":0}]}`;

interface Pick {
  first?: unknown;
  last?: unknown;
  headline?: unknown;
  reason?: unknown;
  hook?: unknown;
  retention?: unknown;
  story?: unknown;
  shareability?: unknown;
}

/** Asks the model for clips and stores them, replacing the unedited ones. */
export async function findMoments(userId: string, id: string) {
  const project = await getProject(userId, id);
  if (!project) return null;
  if (project.status !== "processing" || project.transcribedChunks < project.audioChunks)
    return { status: project.status };
  try {
    const words = await loadTranscript(id, project.audioChunks);
    const sentences = toSentences(words);
    if (!sentences.length) throw new AiError("No speech was found in this video.");
    const brief = project.brief?.trim();
    const prompt = [
      brief ? `Favour moments that fit this brief:\n${brief}\n` : "",
      "Transcript:",
      ...sentences.map((s) => `[${s.index}] (${s.start.toFixed(1)}s) ${s.text}`),
    ].join("\n");
    const answer = (await chatJson(SYSTEM, prompt)) as { clips?: Pick[] };
    const kept = await db
      .select({ id: clips.id, startSec: clips.startSec, endSec: clips.endSec })
      .from(clips)
      .where(and(eq(clips.projectId, id), eq(clips.userId, userId), eq(clips.edited, true)));
    const fresh: (typeof clips.$inferInsert)[] = [];
    for (const pick of answer.clips ?? []) {
      const first = sentences[Number(pick.first)];
      const last = sentences[Number(pick.last)];
      if (!first || !last || last.index < first.index) continue;
      const range = { start: first.start, end: last.end };
      if (range.end - range.start > 120) continue;
      const clash = (other: { start: number; end: number }) => overlap(range, other) > 0.5;
      if (kept.some((k) => clash({ start: k.startSec, end: k.endSec }))) continue;
      const scores = {
        hook: clampScore(pick.hook),
        retention: clampScore(pick.retention),
        story: clampScore(pick.story),
        shareability: clampScore(pick.shareability),
      };
      fresh.push({
        id: crypto.randomUUID(),
        projectId: id,
        userId,
        startSec: range.start,
        endSec: range.end,
        headline: String(pick.headline ?? "").trim().slice(0, 120) || first.text.slice(0, 60),
        reason: String(pick.reason ?? "").trim().slice(0, 300),
        words: JSON.stringify(wordsBetween(words, range.start, range.end)),
        ...scores,
        virality: viralityOf(scores),
      });
    }
    if (!fresh.length && !kept.length) throw new AiError("The model found no clips. Try again, or change the brief.");
    // Exports of replaced clips go with them.
    const replaced = await db
      .select({ id: clips.id, exportKey: clips.exportKey })
      .from(clips)
      .where(and(eq(clips.projectId, id), eq(clips.userId, userId), eq(clips.edited, false)));
    const exportKeys = replaced.map((c) => c.exportKey).filter((k): k is string => !!k);
    if (exportKeys.length) await env.files.delete(exportKeys);
    const replacedIds = replaced.map((c) => c.id);
    await db.batch([
      db
        .update(posts)
        .set({ clipId: null })
        .where(and(eq(posts.userId, userId), inArray(posts.clipId, replacedIds.length ? replacedIds : [""]))),
      db.delete(clips).where(and(eq(clips.projectId, id), eq(clips.userId, userId), eq(clips.edited, false))),
      ...fresh.map((clip) => db.insert(clips).values(clip)),
      db
        .update(projects)
        .set({ status: "ready", error: null })
        .where(and(eq(projects.id, id), eq(projects.userId, userId))),
    ]);
    return { status: "ready" as const };
  } catch (error) {
    await fail(userId, id, messageOf(error));
    return { status: "failed" as const };
  }
}

function messageOf(error: unknown) {
  if (error instanceof AiError) return error.message;
  console.error(error);
  return "Something went wrong while finding clips. Try again.";
}

const round = (n: number) => Math.round(n * 1000) / 1000;
