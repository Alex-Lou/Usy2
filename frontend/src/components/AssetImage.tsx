import { useEffect, useState } from "react";
import { useInView } from "../hooks/useInView";
import { getAssetUrl, getThumbUrl } from "../lib/api/blobCache";
import { BACKDROP_STYLE, framingStyle, needsBackdrop, type Framing } from "../lib/framing";

// Loads a protected image (authenticated fetch -> object URL) only once it
// comes near the screen, through the shared cache (see blobCache.ts).
// `framing`: which part shows in the frame (the parent must clip: overflow-hidden).
// `ratio`: width / height kept by the placeholder while loading, where nothing else sizes it
// (the photo's size when the server knows it, else a default shape).
// `thumbnail`: a small copy is enough (a grid of tiles).
export function AssetImage({
  assetId,
  className,
  framing,
  ratio,
  thumbnail,
}: {
  assetId: number;
  className?: string;
  framing?: Framing | null;
  ratio?: number;
  thumbnail?: boolean;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!inView || src) return;
    let cancelled = false;
    (thumbnail ? getThumbUrl : getAssetUrl)(assetId)
      .then((url) => !cancelled && setSrc(url))
      .catch(() => {
        /* leave placeholder */
      });
    return () => {
      cancelled = true;
    };
  }, [assetId, inView, src, thumbnail]);

  if (!src) return <div ref={ref} className={`animate-pulse bg-border ${className ?? ""}`} style={ratio ? { aspectRatio: String(ratio) } : undefined} />;
  if (needsBackdrop(framing)) {
    // Zoomed out: the box takes the image's place, a blurred copy fills the edges.
    return (
      <span className={`relative block overflow-hidden ${className ?? ""}`}>
        <img src={src} alt="" decoding="async" aria-hidden="true" className="absolute inset-0 h-full w-full" style={BACKDROP_STYLE} />
        <img src={src} alt="" decoding="async" className="absolute inset-0 h-full w-full" style={framingStyle(framing)} />
      </span>
    );
  }
  return <img src={src} alt="" decoding="async" className={className} style={framingStyle(framing)} />;
}
