import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AssetImage } from "../../components/AssetImage";
import { Icon } from "../../components/ui/Icon";
import { useInView } from "../../hooks/useInView";
import { getAssetUrl } from "../../lib/api/blobCache";
import { listPhotos } from "./api";
import type { Album } from "./types";
import { liteOn } from "../../lib/lite";

/*
 * ✨ An album on the shelf (« MemoCat vivant, la suite »), light on the server: the page asks for
 * ONE thing at a time, whatever the number of albums (a queue), and never a thumbnail (each one is
 * made on the server, two at a time: many at once held the server up, and the whole app with it).
 *  - its cover, as before; now and then (one album every few seconds, only those on the screen,
 *    never while the app is hidden or the phone asks for less motion) another of its photos fades
 *    in, then the next…;
 *  - a pile drawn behind it (no photo), which fans out at a touch;
 *  - « +3 »: photos added since I last opened it (counted from the list alone, AlbumsPage).
 */

/** One request at a time for the whole shelf. */
let line: Promise<unknown> = Promise.resolve();
export function oneAtATime<T>(work: () => Promise<T>): Promise<T> {
  const next = line.then(work, work);
  line = next.catch(() => {});
  return next;
}

/** The tiles on screen that can turn, in order; one of them turns every TURN_MS. */
const turners = new Set<() => Promise<void>>();
const TURN_MS = 6000;
let ticker = 0;
let turning = false;
let nextIndex = 0;
function tick() {
  if (turning || document.visibilityState !== "visible" || !turners.size) return;
  const all = [...turners];
  const turn = all[nextIndex++ % all.length];
  turning = true;
  void turn().finally(() => (turning = false));
}
function addTurner(t: () => Promise<void>): () => void {
  turners.add(t);
  if (!ticker) ticker = window.setInterval(tick, TURN_MS);
  return () => {
    turners.delete(t);
    if (!turners.size && ticker) {
      window.clearInterval(ticker);
      ticker = 0;
    }
  };
}

const still = () => liteOn() || matchMedia("(prefers-reduced-motion: reduce)").matches;

export function AlbumTile({ album, added }: { album: Album; added: number }) {
  const [ref, inView] = useInView<HTMLAnchorElement>();
  // The photo shown over the cover (null: the cover), and the one before it (fading out).
  const [faces, setFaces] = useState<{ key: number; src: string }[]>([]);
  const photos = useRef<number[] | null>(null);
  const shown = useRef(0);

  useEffect(() => {
    if (!inView || album.photoCount < 2 || still()) return;
    return addTurner(async () => {
      if (!photos.current) {
        const page = await oneAtATime(() => listPhotos(album.id, 0, 30));
        photos.current = page.content.map((p) => p.assetId).filter((id) => id !== album.coverAssetId);
      }
      const ids = photos.current;
      if (!ids.length) return;
      const assetId = ids[shown.current++ % ids.length];
      const src = await oneAtATime(() => getAssetUrl(assetId));
      setFaces((f) => [...f.slice(-1), { key: assetId, src }]); // (the one before stays under it while it fades in)
    });
  }, [inView, album.id, album.photoCount, album.coverAssetId]);

  return (
    <Link ref={ref} to={`/albums/${album.id}`} className="mc-album group relative block aspect-square press">
      {album.photoCount > 1 && (
        <>
          <span className="mc-album-back mc-album-back--1 absolute inset-1 rounded-token border border-border bg-surface-2" aria-hidden="true" />
          <span className="mc-album-back mc-album-back--2 absolute inset-1 rounded-token border border-border bg-surface" aria-hidden="true" />
        </>
      )}
      <span className="mc-album-face absolute inset-0 overflow-hidden rounded-token border border-border bg-surface-2 shadow-card">
        {album.coverAssetId ? (
          <span className="absolute inset-0">
            <AssetImage assetId={album.coverAssetId} framing={album.coverFraming} className="h-full w-full object-cover" />
          </span>
        ) : (
          <span className="grid h-full w-full place-items-center text-text-muted">
            <Icon name="images" size={34} />
          </span>
        )}
        {faces.map((f) => (
          <span key={f.key} className="mc-album-pic absolute inset-0" aria-hidden="true">
            <img src={f.src} alt="" decoding="async" className="h-full w-full object-cover" />
          </span>
        ))}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3">
          <span className="block truncate font-semibold text-white">{album.title}</span>
          <span className="block text-xs text-white/70">{album.photoCount} photo{album.photoCount > 1 ? "s" : ""}</span>
        </span>
      </span>
      {added > 0 && (
        <span className="mc-album-new absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-bold" aria-label={`${added} nouvelle${added > 1 ? "s" : ""} photo${added > 1 ? "s" : ""}`}>
          +{added}
        </span>
      )}
    </Link>
  );
}
