// Pure helpers for transcripts and clip scores, shared by the server and pages.

export interface Word {
  /** Text as spoken, punctuation included. */
  t: string;
  /** Start and end, in seconds from the start of the video. */
  s: number;
  e: number;
}

export interface Sentence {
  index: number;
  start: number;
  end: number;
  text: string;
  firstWord: number;
  lastWord: number;
}

const SENTENCE_END = /[.!?…。！？]["')\]]*$/;

/** Groups words into sentences on end punctuation or a long pause. */
export function toSentences(words: Word[]): Sentence[] {
  const sentences: Sentence[] = [];
  let first = 0;
  for (let i = 0; i < words.length; i++) {
    const word = words[i]!;
    const next = words[i + 1];
    const ends =
      !next ||
      SENTENCE_END.test(word.t) ||
      next.s - word.e > 1.2 ||
      i - first >= 60;
    if (!ends) continue;
    const slice = words.slice(first, i + 1);
    sentences.push({
      index: sentences.length,
      start: slice[0]!.s,
      end: word.e,
      text: slice.map((w) => w.t).join(" "),
      firstWord: first,
      lastWord: i,
    });
    first = i + 1;
  }
  return sentences;
}

/** The overall score: the hook weighs most, as it decides whether anyone stays. */
export function viralityOf(scores: {
  hook: number;
  retention: number;
  story: number;
  shareability: number;
}): number {
  return Math.round(
    0.35 * scores.hook +
      0.25 * scores.retention +
      0.2 * scores.story +
      0.2 * scores.shareability,
  );
}

export function clampScore(value: unknown): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}

/** The words that overlap [start, end]. */
export function wordsBetween(words: Word[], start: number, end: number) {
  return words.filter((w) => w.e > start && w.s < end);
}

/** How much of the shorter range the two ranges share, 0 to 1. */
export function overlap(
  a: { start: number; end: number },
  b: { start: number; end: number },
): number {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  const shorter = Math.min(a.end - a.start, b.end - b.start);
  return shared > 0 && shorter > 0 ? shared / shorter : 0;
}

/** 75.4 as "1:15"; 3725 as "1:02:05". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "–";
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

export const LOW_SCORE = 50;
