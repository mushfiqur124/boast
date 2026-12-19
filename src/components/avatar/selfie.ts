// Client helpers for the selfie -> avatar flow: downscale a photo to a small JPEG and ask
// /api/avatar-traits to read it. The photo only lives in memory; nothing is stored.
import { normalizeTraits, type AvatarTraits } from './traits';

// Small is plenty for picking hair, skin and clothes, and uploads fast on a phone.
export const SELFIE_MAX_SIDE = 384;
const ENDPOINT = '/api/avatar-traits';

/** Draw any image source onto a canvas at most `max` px on its long side; returns base64 JPEG (no prefix). */
export function toJpegBase64(source: CanvasImageSource, width: number, height: number, max = SELFIE_MAX_SIDE, quality = 0.8): string {
  if (!width || !height) throw new Error('The photo is empty.');
  const scale = Math.min(1, max / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot process photos.');
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, 0, 0, w, h);
  const url = canvas.toDataURL('image/jpeg', quality);
  canvas.width = canvas.height = 0;
  return url.slice(url.indexOf(',') + 1);
}

/** Current frame of a playing <video>. */
export function captureVideoFrame(video: HTMLVideoElement): string {
  return toJpegBase64(video, video.videoWidth, video.videoHeight);
}

/** A picked/uploaded file, EXIF rotation applied where the browser supports it. */
export async function fileToJpegBase64(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not a photo.');
  if (file.size > 25_000_000) throw new Error('That photo is huge. Pick a smaller one.');
  if ('createImageBitmap' in window) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      try {
        return toJpegBase64(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to <img> (e.g. HEIC in some browsers).
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return toJpegBase64(img, img.naturalWidth, img.naturalHeight);
  } catch {
    throw new Error("Couldn't open that photo. Try a JPEG or PNG.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Send a base64 JPEG to the API and get validated traits back. Throws Error with a readable message. */
export async function requestSelfieTraits(base64Jpeg: string, signal?: AbortSignal): Promise<AvatarTraits> {
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64Jpeg, mimeType: 'image/jpeg' }),
      signal,
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new Error("Couldn't reach the server. Check your connection.");
  }
  let body: { traits?: unknown; error?: unknown } = {};
  try {
    body = await res.json();
  } catch {
    // Non-JSON (e.g. the dev server has no /api): handled below.
  }
  if (!res.ok) {
    if (typeof body.error === 'string' && body.error) throw new Error(body.error);
    if (res.status === 504) throw new Error('The AI took too long. Try again, or build your look by hand below.');
    throw new Error('The avatar robot is offline right now.');
  }
  const traits = normalizeTraits(body.traits);
  if (!traits) throw new Error('The avatar robot sent back nonsense. Try again.');
  return traits;
}

export const cameraSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
