// Renders a clip to a 9:16 video in the browser, captions and headline burned in.
import { drawFrame, type FrameOptions } from "./frame";
import { seek } from "./faces";

const WIDTH = 720;
const HEIGHT = 1280;

const TYPES = [
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4;codecs=avc1,opus",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm",
];

export async function renderClip(
  source: string,
  start: number,
  end: number,
  options: FrameOptions,
  onProgress: (fraction: number) => void,
): Promise<Blob> {
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "video/webm";
  const video = document.createElement("video");
  video.src = source;
  video.playsInline = true;
  video.preload = "auto";
  await new Promise<void>((resolve, reject) => {
    video.onloadeddata = () => resolve();
    video.onerror = () => reject(new Error("The video couldn't be loaded."));
  });
  await seek(video, start);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const stream = canvas.captureStream(30);
  const audio = new AudioContext();
  const output = audio.createMediaStreamDestination();
  audio.createMediaElementSource(video).connect(output);
  for (const track of output.stream.getAudioTracks()) stream.addTrack(track);

  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  drawFrame(ctx, video, options, start);
  recorder.start(1000);
  await video.play();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const t = video.currentTime;
      drawFrame(ctx, video, options, t);
      onProgress(Math.min(1, (t - start) / (end - start)));
      if (t >= end || video.ended) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  video.pause();
  recorder.stop();
  await stopped;
  await audio.close();
  return new Blob(chunks, { type: type.split(";")[0] });
}
