import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "../../components/ui/Icon";

const HANDLE = 26; // px: the handle stays inside the bar

/** MemoChat's clarity in words, for a screen reader. */
function chatWords(v: number): string {
  if (v < 12) return "nuit profonde";
  if (v < 38) return "foncé";
  if (v < 50) return "foncé doux";
  if (v < 63) return "clair doux";
  if (v < 88) return "clair";
  return "lumineux";
}

/** MemoCat's colours in words (50: as they always were). */
function appWords(v: number): string {
  if (v < 20) return "bien plus foncées";
  if (v < 45) return "plus foncées";
  if (v <= 55) return "comme d'origine";
  if (v <= 80) return "plus claires";
  return "bien plus claires";
}

/** The background's own clarity in words (50: as MemoChat's clarity draws it). */
function bgWords(v: number): string {
  if (v < 20) return "bien plus foncé";
  if (v < 45) return "plus foncé";
  if (v <= 55) return "comme d'origine";
  if (v <= 80) return "plus clair";
  return "bien plus clair";
}

/**
 * How dark or light, under the palettes: « Plus foncé » on the left, « Plus clair » on the right.
 * `tone` "chat": all of MemoChat, from the deepest night to the brightest light (the text turns
 * dark half-way); "app": MemoCat's colours (`sample`: their variables, for the bar's own shades);
 * "bg": the gradient or plain colour of Options › Fond (`sample`: its tints, ChatBackdrop's).
 * A finger on it brings the handle there and slides it; focused, ← → move it a little, Page ↑ ↓
 * more, Début / Fin to the ends.
 */
export function LumSlider({
  value,
  onChange,
  tone = "chat",
  sample,
}: {
  value: number;
  onChange: (lum: number) => void;
  tone?: "chat" | "app" | "bg";
  sample?: CSSProperties;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const sliding = useRef(false);

  const at = (e: PointerEvent) => {
    const box = bar.current!.getBoundingClientRect();
    const u = (e.clientX - box.left - HANDLE / 2) / Math.max(1, box.width - HANDLE);
    return Math.round(Math.max(0, Math.min(1, u)) * 100);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    sliding.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(at(e));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (sliding.current) onChange(at(e));
  };
  const up = () => {
    sliding.current = false;
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowRight: value + 2, ArrowUp: value + 2, ArrowLeft: value - 2, ArrowDown: value - 2, PageUp: value + 10, PageDown: value - 10, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onChange(Math.max(0, Math.min(100, to)));
  };
  const chat = tone !== "app"; // the background's slider is MemoChat's too

  return (
    <div className="flex items-center gap-2.5">
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-text-muted" aria-hidden="true">
        <Icon name="moon" size={14} /> Plus foncé
      </span>
      <div
        ref={bar}
        className={tone === "bg" ? "msg-lum msg-lum--bg" : chat ? "msg-lum" : "app-colors app-lum"}
        role="slider"
        tabIndex={0}
        aria-label={tone === "bg" ? "Fond plus foncé ou plus clair" : chat ? "Clarté" : "Couleurs plus foncées ou plus claires"}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={tone === "bg" ? bgWords(value) : chat ? chatWords(value) : appWords(value)}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={keys}
        style={{ ...sample, "--v": String(value / 100) } as CSSProperties}
      >
        <span className={chat ? "msg-lum-handle" : "app-lum-handle"} aria-hidden="true" />
      </div>
      <span className="flex shrink-0 items-center gap-1 text-[11px] font-semibold text-text-muted" aria-hidden="true">
        Plus clair <Icon name="sun" size={14} />
      </span>
    </div>
  );
}
