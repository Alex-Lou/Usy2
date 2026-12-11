import { fetchBlobUrl } from "./client";

/**
 * Shared, bounded cache of protected images as object URLs: each file is
 * downloaded once (parallel requests for the same id share one download) and
 * the least recently used ones are released beyond MAX_ENTRIES, so memory
 * stays flat however many photos/GIFs a conversation holds.
 */
const MAX_ENTRIES = 60;
/**
 * Part of the address of every file: bumped when the server starts serving files
 * differently (v2: GIFs stop after a few loops), so phones don't keep the old copy
 * they cached for 30 days.
 */
const SERVED_AS = "v=2";
const cache = new Map<string, Promise<string>>(); // by address; insertion order = recency

/**
 * At most AT_ONCE images on their way at a time, for the whole app, the latest asked first (the
 * screen just opened before the one just left). An album opened used to ask for all its photos at
 * once: the server, each one read whole, filled every request thread and connection (the profile
 * and everything else « Chargement… »), and the phone gave up after 10 s and asked again.
 */
const AT_ONCE = 3;
let running = 0;
const waiting: (() => void)[] = [];

function inTurn<T>(work: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      running++;
      work()
        .then(resolve, reject)
        .finally(() => {
          running--;
          waiting.pop()?.();
        });
    };
    if (running < AT_ONCE) run();
    else waiting.push(run);
  });
}

export function getAssetUrl(assetId: number): Promise<string> {
  return cached(`/api/assets/${assetId}?${SERVED_AS}`);
}

/** A small copy of a photo, for the media gallery's grid (the photo itself when none can be made). */
export function getThumbUrl(assetId: number): Promise<string> {
  return cached(`/api/assets/${assetId}/thumb`);
}

function cached(path: string): Promise<string> {
  const hit = cache.get(path);
  if (hit) {
    cache.delete(path);
    cache.set(path, hit); // mark as recently used
    return hit;
  }
  const pending = inTurn(() => fetchBlobUrl(path));
  cache.set(path, pending);
  pending.catch(() => cache.delete(path)); // retry next time
  while (cache.size > MAX_ENTRIES) {
    const [oldestPath, oldest] = cache.entries().next().value as [string, Promise<string>];
    cache.delete(oldestPath);
    oldest.then((url) => URL.revokeObjectURL(url)).catch(() => {});
  }
  return pending;
}
