// Draws one 9:16 frame of a clip: the framed video, the headline and the
// captions. The preview and the export both use it, so what is seen is what
// is rendered. Colours here are part of the video picture, not the page.
import type { Word } from "@/lib/moments";

export const CAPTION_STYLES = [
  { key: "bold", name: "Bold" },
  { key: "boxed", name: "Boxed" },
  { key: "outline", name: "Outline" },
  { key: "pop", name: "Pop" },
  { key: "minimal", name: "Minimal" },
  { key: "karaoke", name: "Karaoke" },
] as const;

export type CaptionStyle = (typeof CAPTION_STYLES)[number]["key"];
export type Framing = "face" | "blur" | "letterbox";

export interface FrameOptions {
  headline: string;
  words: Word[];
  style: CaptionStyle;
  highlightCurrent: boolean;
  dimPrevious: boolean;
  framing: Framing;
  faceTrack: { t: number; x: number }[] | null;
}

const WHITE = "#ffffff";
const BLACK = "#000000";
const ACCENT: Record<CaptionStyle, string> = {
  bold: "#ffd400",
  boxed: "#ffffff",
  outline: "#4ade80",
  pop: "#ff4d8d",
  minimal: "#ffffff",
  karaoke: "#38bdf8",
};

/** The face's horizontal centre at time t, 0 to 1. */
function faceX(track: { t: number; x: number }[] | null, t: number) {
  if (!track?.length) return 0.5;
  let before = track[0]!;
  for (const point of track) {
    if (point.t > t) {
      const span = point.t - before.t || 1;
      return before.x + ((point.x - before.x) * (t - before.t)) / span;
    }
    before = point;
  }
  return before.x;
}

function drawVideo(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, o: FrameOptions, t: number) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, W, H);
  if (o.framing === "face") {
    const scale = Math.max(W / vw, H / vh);
    const sw = W / scale;
    const sx = Math.min(Math.max(faceX(o.faceTrack, t) * vw - sw / 2, 0), vw - sw);
    ctx.drawImage(video, sx, 0, sw, vh, 0, 0, W, H);
    return;
  }
  if (o.framing === "blur") {
    const cover = Math.max(W / vw, H / vh);
    ctx.save();
    ctx.filter = "blur(24px) brightness(0.6)";
    ctx.drawImage(video, (W - vw * cover) / 2, (H - vh * cover) / 2, vw * cover, vh * cover);
    ctx.restore();
  }
  const fit = Math.min(W / vw, H / vh);
  ctx.drawImage(video, (W - vw * fit) / 2, (H - vh * fit) / 2, vw * fit, vh * fit);
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function drawHeadline(ctx: CanvasRenderingContext2D, headline: string) {
  if (!headline.trim()) return;
  const W = ctx.canvas.width;
  const size = Math.round(W * 0.06);
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrap(ctx, headline, W * 0.82);
  const top = ctx.canvas.height * 0.1;
  const width = Math.max(...lines.map((l) => ctx.measureText(l).width)) + size;
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.roundRect((W - width) / 2, top - size * 0.8, width, lines.length * size * 1.25 + size * 0.35, size * 0.3);
  ctx.fill();
  ctx.fillStyle = BLACK;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + i * size * 1.25));
}

/** The few words on screen at time t: the group the current word belongs to. */
function captionGroup(words: Word[], t: number) {
  const size = 3;
  let current = words.findIndex((w) => t >= w.s && t < w.e);
  if (current < 0) {
    current = words.findIndex((w) => w.s > t) - 1;
    if (current < 0) return null;
    if (t - words[current]!.e > 1) return null;
  }
  const start = Math.floor(current / size) * size;
  return { group: words.slice(start, start + size), offset: start, current };
}

function drawCaptions(ctx: CanvasRenderingContext2D, o: FrameOptions, t: number) {
  const found = captionGroup(o.words, t);
  if (!found) return;
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const big = o.style === "pop" ? 0.095 : o.style === "minimal" ? 0.055 : 0.075;
  const size = Math.round(W * big);
  const weight = o.style === "minimal" ? 600 : 900;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const texts = found.group.map((w) => (o.style === "minimal" ? w.t : w.t.toUpperCase()));
  const gap = size * 0.3;
  const widths = texts.map((x) => ctx.measureText(x).width);
  const total = widths.reduce((a, b) => a + b, 0) + gap * (texts.length - 1);
  let x = (W - total) / 2;
  const y = H * 0.72;
  if (o.style === "boxed") {
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.beginPath();
    ctx.roundRect(x - size * 0.4, y - size * 0.75, total + size * 0.8, size * 1.5, size * 0.25);
    ctx.fill();
  }
  texts.forEach((text, i) => {
    const index = found.offset + i;
    const isCurrent = index === found.current;
    const isPast = index < found.current;
    let fill = WHITE;
    if (o.highlightCurrent && isCurrent) fill = ACCENT[o.style];
    if (o.style === "karaoke" && (isPast || isCurrent)) fill = ACCENT.karaoke;
    ctx.globalAlpha = o.dimPrevious && isPast ? 0.45 : 1;
    if (o.style === "pop" && isCurrent) {
      ctx.save();
      ctx.translate(x + widths[i]! / 2, y);
      ctx.scale(1.12, 1.12);
      ctx.translate(-(x + widths[i]! / 2), -y);
    }
    if (o.style === "outline" || o.style === "bold" || o.style === "pop" || o.style === "karaoke") {
      ctx.lineWidth = size * (o.style === "outline" ? 0.16 : 0.1);
      ctx.strokeStyle = BLACK;
      ctx.lineJoin = "round";
      ctx.strokeText(text, x, y);
    }
    if (o.style === "minimal") {
      ctx.shadowColor = "rgba(0,0,0,0.8)";
      ctx.shadowBlur = size * 0.2;
    }
    ctx.fillStyle = o.style === "outline" && !(o.highlightCurrent && isCurrent) ? WHITE : fill;
    ctx.fillText(text, x, y);
    ctx.shadowBlur = 0;
    if (o.style === "pop" && isCurrent) ctx.restore();
    ctx.globalAlpha = 1;
    x += widths[i]! + gap;
  });
}

export function drawFrame(ctx: CanvasRenderingContext2D, video: HTMLVideoElement | null, o: FrameOptions, t: number) {
  if (video && video.readyState >= 2) drawVideo(ctx, video, o, t);
  else {
    ctx.fillStyle = BLACK;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  drawHeadline(ctx, o.headline);
  drawCaptions(ctx, o, t);
}

/** A still sample of a caption style, for the style picker. */
export function drawSample(ctx: CanvasRenderingContext2D, style: CaptionStyle, o: Pick<FrameOptions, "highlightCurrent" | "dimPrevious">) {
  ctx.fillStyle = "#3f3f46";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const words: Word[] = [
    { t: "this", s: 0, e: 1 },
    { t: "changes", s: 1, e: 2 },
    { t: "everything", s: 2, e: 3 },
  ];
  drawCaptions(ctx, { ...o, style, words, headline: "", framing: "letterbox", faceTrack: null }, 1.5);
}
