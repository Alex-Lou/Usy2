import { useEffect, useState } from "react";
import { useInView } from "../../hooks/useInView";
import { Icon } from "../ui/Icon";
import { getLinkPreview, getLinkPreviewImage, type LinkPreviewData } from "../../lib/api/linkPreview";

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * WhatsApp-style card under a post or message: thumbnail, site, title and a
 * bit of description; the whole card opens the link. Loaded only near the
 * screen; nothing is shown when the site gives nothing to preview.
 * `imageHidden`: the card without its picture (not even downloaded).
 * `onToggleImage`: a discreet button over the card to hide or show the picture
 * (the author of a post); beside the link, never inside it.
 */
export function LinkPreview({
  url,
  className = "",
  imageHidden = false,
  onToggleImage,
}: {
  url: string;
  className?: string;
  imageHidden?: boolean;
  onToggleImage?: () => void;
}) {
  const [ref, inView] = useInView<HTMLDivElement>();
  const [data, setData] = useState<LinkPreviewData | null>(null);
  const [image, setImage] = useState<string | null>(null);

  useEffect(() => {
    if (!inView || data) return;
    let cancelled = false;
    getLinkPreview(url)
      .then((d) => !cancelled && setData(d))
      .catch(() => {
        /* no preview: the link in the text stays clickable */
      });
    return () => {
      cancelled = true;
    };
  }, [url, inView, data]);

  useEffect(() => {
    if (!data?.hasImage || imageHidden || image) return;
    let cancelled = false;
    getLinkPreviewImage(data.url)
      .then((src) => !cancelled && setImage(src))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [data, imageHidden, image]);

  if (!data) return <div ref={ref} />;
  if (data.danger) {
    // Known for phishing or malware (the world's lists, checked on our server): no card, a warning.
    return (
      <div
        role="alert"
        className={`rounded-token border-2 border-danger px-3 py-2 text-left text-sm ${className}`}
        style={{ background: "color-mix(in srgb, var(--color-danger) 10%, var(--color-surface))" }}
      >
        <span className="flex items-center gap-1.5 font-semibold text-danger"><Icon name="warn" glass size={16} /> Lien dangereux : ne l'ouvre pas</span>
        <span className="block text-xs text-text-muted">
          {domainOf(url)} · {data.danger}
        </span>
      </div>
    );
  }
  if (!data.title && !data.description) return null;

  const showImage = data.hasImage && !imageHidden;
  const toggle = onToggleImage && data.hasImage;
  const card = (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      onClick={(e) => e.stopPropagation()}
      className={`block overflow-hidden rounded-token border border-border bg-surface-2 text-left text-text press ${toggle ? "" : className}`}
    >
      {showImage && (image ? <img src={image} alt="" decoding="async" className="max-h-44 w-full object-cover" /> : <div className="h-32 animate-pulse bg-border" />)}
      <span className="block px-3 py-2">
        {/* Room on the right for « Afficher l'image » when the author has hidden it. */}
        <span className={`block truncate text-[11px] uppercase tracking-wide text-text-muted ${toggle && !showImage ? "pr-32" : ""}`}>{data.siteName ?? domainOf(url)}</span>
        {data.title && <span className="line-clamp-2 block font-semibold leading-snug">{data.title}</span>}
        {data.description && <span className="line-clamp-2 block text-sm text-text-muted">{data.description}</span>}
      </span>
    </a>
  );
  if (!toggle) return card;

  return (
    <div className={`relative ${className}`}>
      {card}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleImage();
        }}
        className={
          showImage
            ? "absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-bg/80 px-2.5 py-1 text-xs font-semibold text-text shadow-card backdrop-blur press"
            : "absolute right-3 top-1.5 flex items-center gap-1 py-0.5 text-xs font-semibold text-primary press"
        }
      >
        <Icon name={showImage ? "eye-off" : "images"} size={14} />
        {showImage ? "Masquer l'image" : "Afficher l'image"}
      </button>
    </div>
  );
}
