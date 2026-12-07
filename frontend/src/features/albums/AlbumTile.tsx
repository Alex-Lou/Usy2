import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AssetImage } from "../../components/AssetImage";
import { Icon } from "../../components/ui/Icon";
import { useInView } from "../../hooks/useInView";
import { albumSeenAt } from "./albumSeen";
import { listPhotos } from "./api";
import type { Album, Photo } from "./types";

/** What the other one added to an album since I last opened it. */
export interface AlbumNews {
  albumId: number;
  title: string;
  count: number;
  by: string;
  at: string;
}

/** Its photos, newest first (the first page, and the last one when there are more). */
async function newestPhotos(albumId: number): Promise<Photo[]> {
  const first = await listPhotos(albumId, 0, 100);
  const last = first.totalPages > 1 ? (await listPhotos(albumId, first.totalPages - 1, 100)).content : [];
  return [...first.content, ...last].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

const CYCLE_MS = 5000;

/**
 * ✨ An album on the shelf (« MemoCat vivant, la suite »): its cover passes softly between its last
 * photos (only while on the screen, still when the phone asks for less motion), two more peek out
 * behind it like a pile and fan out at a touch, and a « +3 » says what the other one added since I
 * last opened it.
 */
export function AlbumTile({ album, me, onNews }: { album: Album; me: number | undefined; onNews: (n: AlbumNews) => void }) {
  const [ref, inView] = useInView<HTMLAnchorElement>();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [news, setNews] = useState(0);
  const [shown, setShown] = useState(0);

  // Its photos, once it comes near the screen.
  useEffect(() => {
    if (!inView || photos || !album.photoCount) return;
    let alive = true;
    newestPhotos(album.id)
      .then((ps) => {
        if (!alive) return;
        setPhotos(ps);
        const seen = me ? albumSeenAt(me, album.id) : null;
        const fresh = seen ? ps.filter((p) => p.createdAt > seen && p.uploader.id !== me) : [];
        if (fresh.length) {
          setNews(fresh.length);
          onNews({ albumId: album.id, title: album.title, count: fresh.length, by: fresh[0].uploader.displayName, at: fresh[0].createdAt });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [inView, photos, album.id, album.title, album.photoCount, me, onNews]);

  // The faces it shows in turn: its cover, then its newest photos (three in all).
  const faces: { assetId: number; framing?: Album["coverFraming"] }[] = [];
  if (album.coverAssetId) faces.push({ assetId: album.coverAssetId, framing: album.coverFraming });
  for (const p of photos ?? []) {
    if (faces.length >= 3) break;
    if (!faces.some((f) => f.assetId === p.assetId)) faces.push({ assetId: p.assetId });
  }
  const behind = (photos ?? []).filter((p) => !faces.slice(0, 1).some((f) => f.assetId === p.assetId)).slice(0, 2);

  useEffect(() => {
    if (!inView || faces.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setInterval(() => setShown((s) => s + 1), CYCLE_MS + (album.id % 5) * 700); // (not all at once)
    return () => window.clearInterval(t);
  }, [inView, faces.length, album.id]);
  const on = faces.length ? shown % faces.length : 0;

  return (
    <Link ref={ref} to={`/albums/${album.id}`} className="mc-album group relative block aspect-square press">
      {behind.map((p, i) => (
        <span key={p.id} className={`mc-album-back mc-album-back--${i + 1} absolute inset-1 overflow-hidden rounded-token border border-border bg-surface-2`} aria-hidden="true">
          <AssetImage assetId={p.assetId} thumbnail className="h-full w-full object-cover" />
        </span>
      ))}
      <span className="mc-album-face absolute inset-0 overflow-hidden rounded-token border border-border bg-surface-2 shadow-card">
        {faces.length ? (
          faces.map((f, i) => (
            <span key={f.assetId} className={"mc-album-pic absolute inset-0 " + (i === on ? "mc-album-pic--on" : "")} aria-hidden={i !== on}>
              <AssetImage assetId={f.assetId} framing={f.framing} className="h-full w-full object-cover" />
            </span>
          ))
        ) : (
          <span className="grid h-full w-full place-items-center text-text-muted">
            <Icon name="images" size={34} />
          </span>
        )}
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3">
          <span className="block truncate font-semibold text-white">{album.title}</span>
          <span className="block text-xs text-white/70">{album.photoCount} photo{album.photoCount > 1 ? "s" : ""}</span>
        </span>
      </span>
      {news > 0 && (
        <span className="mc-album-new absolute left-2 top-2 rounded-full px-2 py-0.5 text-xs font-bold" aria-label={`${news} nouvelle${news > 1 ? "s" : ""} photo${news > 1 ? "s" : ""}`}>
          +{news}
        </span>
      )}
    </Link>
  );
}
