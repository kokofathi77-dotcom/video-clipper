// Browser-side work on a chosen video: measure it, upload it in parts, and
// pull out its audio as small WAV chunks for transcription.

const PART_BYTES = 10 * 1024 * 1024;
/** Must match CHUNK_SECONDS on the server. */
const CHUNK_SECONDS = 600;
const SAMPLE_RATE = 16000;

async function check(response: Response) {
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Upload failed (${response.status})`);
  }
  return response;
}

/** The video's length in seconds, or null when the browser can't read it. */
export function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (value: number | null) => {
      URL.revokeObjectURL(url);
      resolve(value);
    };
    video.preload = "metadata";
    video.onloadedmetadata = () =>
      done(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => done(null);
    video.src = url;
  });
}

export async function uploadSource(
  projectId: string,
  file: File,
  onProgress: (fraction: number) => void,
) {
  const parts: { partNumber: number; etag: string }[] = [];
  const count = Math.max(1, Math.ceil(file.size / PART_BYTES));
  for (let i = 0; i < count; i++) {
    const chunk = file.slice(i * PART_BYTES, (i + 1) * PART_BYTES);
    const response = await check(
      await fetch(`/api/projects/${projectId}/source/part/${i + 1}`, {
        method: "PUT",
        body: chunk,
      }),
    );
    parts.push((await response.json()) as { partNumber: number; etag: string });
    onProgress((i + 1) / count);
  }
  await check(
    await fetch(`/api/projects/${projectId}/source/complete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parts }),
    }),
  );
}

/** Decodes the audio track and uploads it as mono 16 kHz WAV chunks. */
export async function uploadAudio(
  projectId: string,
  file: File,
): Promise<{ chunks: number; duration: number | null }> {
  let samples: Float32Array;
  try {
    const context = new OfflineAudioContext(1, 1, SAMPLE_RATE);
    const buffer = await context.decodeAudioData(await file.arrayBuffer());
    samples = mixDown(buffer);
  } catch {
    return { chunks: 0, duration: null };
  }
  const perChunk = CHUNK_SECONDS * SAMPLE_RATE;
  const chunks = Math.ceil(samples.length / perChunk);
  for (let i = 0; i < chunks; i++) {
    const wav = toWav(samples.subarray(i * perChunk, (i + 1) * perChunk));
    await check(
      await fetch(`/api/projects/${projectId}/audio/${i}`, {
        method: "PUT",
        headers: { "content-type": "audio/wav" },
        body: wav,
      }),
    );
  }
  return { chunks, duration: samples.length / SAMPLE_RATE };
}

function mixDown(buffer: AudioBuffer): Float32Array {
  if (buffer.numberOfChannels === 1) return buffer.getChannelData(0);
  const out = new Float32Array(buffer.length);
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < data.length; i++) out[i]! += data[i]! / buffer.numberOfChannels;
  }
  return out;
}

function toWav(samples: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([view], { type: "audio/wav" });
}
