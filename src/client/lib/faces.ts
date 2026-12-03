// Finds the face's horizontal position through a clip, for the face-tracked crop.

/** Samples the clip every half second; seconds without a face keep the last position. */
export async function trackFace(
  video: HTMLVideoElement,
  start: number,
  end: number,
  onProgress: (fraction: number) => void,
): Promise<{ t: number; x: number }[]> {
  const faceapi = await import("@vladmandic/face-api");
  if (!faceapi.nets.tinyFaceDetector.isLoaded) {
    await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
  }
  const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 });
  const track: { t: number; x: number }[] = [];
  let last = 0.5;
  for (let t = start; t <= end; t += 0.5) {
    await seek(video, t);
    const found = await faceapi.detectAllFaces(video, options);
    const biggest = found.sort((a, b) => b.box.area - a.box.area)[0];
    if (biggest && video.videoWidth) last = (biggest.box.x + biggest.box.width / 2) / video.videoWidth;
    track.push({ t: Math.round(t * 100) / 100, x: Math.round(last * 1000) / 1000 });
    onProgress((t - start) / Math.max(end - start, 0.5));
  }
  // Smooth so the crop glides rather than jumps.
  return track.map((point, i) => {
    const near = track.slice(Math.max(0, i - 2), i + 3);
    return { t: point.t, x: Math.round((near.reduce((s, p) => s + p.x, 0) / near.length) * 1000) / 1000 };
  });
}

export function seek(video: HTMLVideoElement, t: number) {
  return new Promise<void>((resolve) => {
    if (Math.abs(video.currentTime - t) < 0.01 && video.readyState >= 2) return resolve();
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = t;
  });
}
