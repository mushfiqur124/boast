// Reveal music for Dawg of the Year: an audio file the host picks, kept in this browser's
// IndexedDB only. It is never uploaded, so the host can use their own copy of a song.
const DB = 'boast-dawg';
const STORE = 'music';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = run(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface RevealTrack {
  name: string;
  blob: Blob;
}

const key = (competitionId: string) => `reveal:${competitionId}`;

export const saveRevealTrack = (competitionId: string, file: File) =>
  tx('readwrite', s => s.put({ name: file.name, blob: file } satisfies RevealTrack, key(competitionId)));

export const loadRevealTrack = async (competitionId: string): Promise<RevealTrack | null> => {
  try {
    return ((await tx('readonly', s => s.get(key(competitionId)))) as RevealTrack | undefined) ?? null;
  } catch {
    return null;
  }
};

export const removeRevealTrack = (competitionId: string) => tx('readwrite', s => s.delete(key(competitionId)));

/** Fade an <audio> out, then pause it. */
export function fadeOut(audio: HTMLAudioElement, ms = 1200) {
  const from = audio.volume;
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / ms);
    audio.volume = from * (1 - k);
    if (k < 1) requestAnimationFrame(step);
    else {
      audio.pause();
      audio.volume = from;
    }
  };
  requestAnimationFrame(step);
}
