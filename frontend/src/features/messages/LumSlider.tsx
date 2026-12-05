import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Icon } from "../../components/ui/Icon";

const HANDLE = 26; // px: the handle stays inside the bar

/** In words, for a screen reader. */
function words(v: number): string {
  if (v < 12) return "nuit profonde";
  if (v < 38) return "foncé";
  if (v < 50) return "foncé doux";
  if (v < 63) return "clair doux";
  if (v < 88) return "clair";
  return "lumineux";
}

/**
 * How clear MemoChat is (Options, beside the colour wheel): a bar from the brightest light (top)
 * to the deepest night (bottom); the text turns dark half-way. A finger on it brings the handle
 * there and slides it; focused, ↑ ↓ move it a little, Page ↑ ↓ more, Début / Fin to the ends.
 */
export function LumSlider({ value, onChange }: { value: number; onChange: (lum: number) => void }) {
  const bar = useRef<HTMLDivElement>(null);
  const sliding = useRef(false);

  const at = (e: PointerEvent) => {
    const box = bar.current!.getBoundingClientRect();
    const u = 1 - (e.clientY - box.top - HANDLE / 2) / Math.max(1, box.height - HANDLE);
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
    const to = { ArrowUp: value + 2, ArrowDown: value - 2, PageUp: value + 10, PageDown: value - 10, Home: 0, End: 100 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onChange(Math.max(0, Math.min(100, to)));
  };

  return (
    <div className="flex flex-col items-center gap-1.5">
      <Icon name="sun" size={15} className="text-text-muted" />
      <div
        ref={bar}
        className="msg-lum"
        role="slider"
        tabIndex={0}
        aria-label="Clarté"
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={words(value)}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={keys}
        style={{ "--v": String(value / 100) } as CSSProperties}
      >
        <span className="msg-lum-handle" aria-hidden="true" />
      </div>
      <Icon name="moon" size={15} className="text-text-muted" />
    </div>
  );
}
