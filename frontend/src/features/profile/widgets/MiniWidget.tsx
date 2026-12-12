import { useEffect, useState } from "react";
import { SPECIES, type Species } from "../../../app/companion";
import { ZoomableImage } from "../../../components/photo/ZoomableImage";
import { usePageVisible } from "../../../hooks/usePageVisible";
import { livingKindOf, LivingCompanion } from "../../../components/companions/LivingCompanion";
import { Animal } from "../../../components/ui/animals";
import { HeartMark, SparkleMarks } from "../../../components/ui/decor";
import { useCouple } from "../../couple/useCouple";
import type { Widget } from "../types";
import { PinCard } from "./PinsWidget";
import { isWebAddress } from "./pinSuggestions";
import { SCENES } from "./scenes";
import { withKao } from "../../messages/kaoText";

/** Text-like widgets take the whole row; the others are small square-ish tiles. */
export function isWideMini(widget: Widget): boolean {
  // The living companions need room to wander.
  return ["quote", "richtext", "pins"].includes(widget.type) || (widget.type === "svg" && livingKindOf(widget.variant) !== null);
}

const TILE = "flex h-full min-h-16 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-2xl bg-surface-2/60 p-1.5 text-center";

/**
 * A widget shrunk for the side menu: soft, tiny, no heavy borders. Text is
 * rendered as text nodes (escaped); rich text shows as plain text here.
 */
export function MiniWidget({ widget, ownerId }: { widget: Widget; ownerId?: number }) {
  switch (widget.type) {
    case "quote":
    case "richtext":
      return (
        <p className="line-clamp-2 rounded-2xl bg-surface-2/60 px-3 py-2 text-[11px] italic leading-snug text-text-muted">
          “{plain(widget.text)}”
        </p>
      );
    case "mood":
      return <MiniMood ownerId={ownerId} />;
    case "clock":
      return <MiniClock label={widget.label} />;
    case "countdown":
      return <MiniCountdown date={widget.date} label={widget.label} />;
    case "image":
      return <ZoomableImage assetId={widget.assetId} className="w-full" imgClassName="aspect-square w-full rounded-2xl object-cover" />;
    case "svg":
      return <MiniScene variant={widget.variant} />;
    case "pins": {
      // The same little cards as on the profile, two per row.
      const safe = widget.pins.filter((p) => isWebAddress(p.url));
      if (safe.length === 0) return null;
      return (
        <div className="rounded-2xl bg-surface-2/60 p-2">
          {widget.label && <p className="mb-1 truncate px-0.5 text-xs font-semibold text-primary">{widget.label}</p>}
          <div className="grid grid-cols-2 gap-x-2 gap-y-3 pt-2">
            {safe.map((pin, i) => (
              <PinCard key={`${pin.url}-${i}`} pin={pin} index={i} />
            ))}
          </div>
        </div>
      );
    }
    default:
      return null;
  }
}

/** Rich text markers (**, _, ~…) are dropped for the one-line preview. */
function plain(text: string): string {
  return text.replace(/[*_~`#>[\]]/g, "").trim();
}

function MiniScene({ variant }: { variant: string }) {
  const living = livingKindOf(variant);
  if (living) {
    return (
      <div className={TILE}>
        <LivingCompanion kind={living} scene="tile" />
      </div>
    );
  }
  const Scene = SCENES[variant];
  if (Scene) {
    return (
      <div className={TILE}>
        <div className="w-full [&_svg]:max-w-none">
          <Scene />
        </div>
      </div>
    );
  }
  return (
    <div className={TILE}>
      {(SPECIES as readonly string[]).includes(variant) ? (
        <Animal species={variant as Species} size={40} />
      ) : variant === "heart" ? (
        <HeartMark size={34} />
      ) : (
        <SparkleMarks size={34} />
      )}
    </div>
  );
}

/** One person's live mood; without an owner (shared widgets) both moods side by side. */
function MiniMood({ ownerId }: { ownerId?: number }) {
  const { couple } = useCouple();
  if (ownerId === undefined) {
    const moods = couple?.moods ?? [];
    return (
      <div className={TILE} title={moods.map((m) => m.label).filter(Boolean).join(" · ") || undefined}>
        <span className="text-2xl leading-none">{moods.length ? moods.map((m) => m.emoji).join(" ") : "…"}</span>
      </div>
    );
  }
  const mood = couple?.moods.find((m) => m.userId === ownerId);
  return (
    <div className={TILE} title={mood?.label ?? undefined}>
      <span className="text-2xl leading-none">{mood?.emoji ?? "…"}</span>
      {mood?.label && <span className="w-full truncate text-[10px] text-text-muted">{withKao(mood.label)}</span>}
    </div>
  );
}

function MiniClock({ label }: { label?: string }) {
  const [now, setNow] = useState(() => new Date());
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible) return; // out of sight: no clock
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, [visible]);
  return (
    <div className={TILE}>
      <span className="font-display text-base font-bold tabular-nums text-text">
        {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
      </span>
      {label && <span className="w-full truncate text-[10px] text-text-muted">{label}</span>}
    </div>
  );
}

function MiniCountdown({ date, label }: { date: string; label?: string }) {
  const target = new Date(date).getTime();
  if (Number.isNaN(target)) return null;
  const days = Math.ceil((target - Date.now()) / 86_400_000); // same count as the "Nous" banner
  const past = days < 0;
  return (
    <div className={TILE}>
      <span className="font-display text-base font-bold text-primary tabular-nums">{past ? `${-days} j` : `J-${days}`}</span>
      <span className="w-full truncate text-[10px] text-text-muted">{label || (past ? "Depuis" : "Bientôt")}</span>
    </div>
  );
}
