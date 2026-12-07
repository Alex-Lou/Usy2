/*
 * ✨ When I last looked at each album, on this phone (per account): what the other one added since
 * is « new » (AlbumsPage, the home's AwayDigest). An album never looked at starts now, so the first visit
 * shows no flood.
 * Storage unavailable: nothing is ever new, nothing else changes.
 */
const key = (me: number) => `memocat.albumsSeen.${me}`;

/** When I last opened it, and how many photos it had then. */
interface Seen {
  at: string;
  n?: number;
}

function read(me: number): Record<string, Seen> {
  try {
    return JSON.parse(localStorage.getItem(key(me)) ?? "{}") as Record<string, Seen>;
  } catch {
    return {};
  }
}

function write(me: number, all: Record<string, Seen>) {
  try {
    localStorage.setItem(key(me), JSON.stringify(all));
  } catch {
    /* not remembered */
  }
}

/** I opened that album (with n photos): everything in it is seen. */
export function markAlbumSeen(me: number, albumId: number, n?: number): void {
  const all = read(me);
  all[albumId] = { at: new Date().toISOString(), n };
  write(me, all);
}

/** The albums that have more photos than when I last opened them (the home's « Pendant ton absence »). */
export function albumGrowth<A extends { id: number; photoCount: number }>(me: number, albums: A[]): { album: A; added: number }[] {
  const all = read(me);
  const grown: { album: A; added: number }[] = [];
  let changed = false;
  for (const a of albums) {
    const seen = all[a.id];
    if (seen?.n == null) {
      all[a.id] = { at: seen?.at ?? new Date().toISOString(), n: a.photoCount }; // (counted from now on)
      changed = true;
    } else if (a.photoCount > seen.n) grown.push({ album: a, added: a.photoCount - seen.n });
  }
  if (changed) write(me, all);
  return grown;
}
