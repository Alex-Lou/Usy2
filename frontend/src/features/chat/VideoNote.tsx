import { useEffect, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { useInView } from "../../hooks/useInView";
import { fetchBlobUrl } from "../../lib/api/client";
import type { Asset } from "../../lib/api/assets";
import { formatSize } from "./attachments";

/**
 * A video in a message: a card first (name, size, ▶), the file is only fetched
 * when tapped (up to 100 MB: never downloaded just by scrolling past), then it
 * plays right there with the phone's own controls. Played to the end, or scrolled away, it goes
 * back to its card and its file leaves the phone's memory (a 100 MB video kept for as long as the
 * conversation stays open, a few of them took the app past its memory); a tap fetches it again.
 */
export function VideoNote({ asset, mine }: { asset: Asset; mine: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [ref, onScreen] = useInView<HTMLDivElement>();

  useEffect(() => () => {
    if (src) URL.revokeObjectURL(src);
  }, [src]);

  // Scrolled away: back to the card (the effect above lets the file go).
  useEffect(() => {
    if (!onScreen && src) setSrc(null);
  }, [onScreen, src]);

  async function open() {
    if (loading || src) return;
    setLoading(true);
    setError(false);
    try {
      setSrc(await fetchBlobUrl(`/api/assets/${asset.id}`));
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  // One box for the card and the video: the screen watcher stays on it whichever shows.
  return <div ref={ref}>{src ? (
    <video src={src} controls autoPlay playsInline onEnded={() => setSrc(null)} className="block max-h-80 w-64 max-w-full rounded-token bg-black" />
  ) : (
    <button
      type="button"
      onClick={() => void open()}
      aria-label={`Lire la vidéo ${asset.originalFilename}`}
      className={
        "flex w-64 max-w-full items-center gap-3 rounded-token px-3 py-2.5 text-left press " +
        (mine ? "bg-black/15" : "border border-border bg-surface")
      }
    >
      <span className={"grid h-10 w-10 shrink-0 place-items-center rounded-full " + (mine ? "bg-white/25" : "bg-primary text-white")}>
        <Icon name="play" size={18} className={loading ? "animate-pulse" : ""} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1 truncate text-sm font-semibold">
          <Icon name="video" glass size={15} />
          Vidéo
        </span>
        <span className={"block text-xs " + (mine ? "opacity-80" : "text-text-muted")}>
          {error ? "Lecture impossible, réessaie" : loading ? "Chargement…" : `${formatSize(asset.sizeBytes)} · Toucher pour lire`}
        </span>
      </span>
    </button>
  )}</div>;
}
