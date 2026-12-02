import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { Tint } from "./messageColors";

/** How far from the middle a full colour sits (the handles stay inside the wheel). */
const REACH = 0.86;

/** A handle's place on the wheel, from the middle (in % of the wheel's width): the hue all around, the strength outwards. */
function place(t: Tint): { x: number; y: number } {
  const angle = (t.hue * Math.PI) / 180;
  const r = (t.sat / 100) * REACH * 50;
  return { x: 50 + Math.sin(angle) * r, y: 50 - Math.cos(angle) * r };
}

/**
 * The colour wheel of Options: one handle per colour (1 to 3, numbered). All around, the hue;
 * towards the middle, the colour softens to grey. A finger (or the mouse) on the wheel brings the
 * nearest handle there and slides it; on a focused handle, ← → turn the hue, ↑ ↓ the strength.
 */
export function ColorWheel({ tints, labels, onChange }: { tints: Tint[]; labels: string[]; onChange: (index: number, tint: Tint) => void }) {
  const wheel = useRef<HTMLDivElement>(null);
  const sliding = useRef<number | null>(null);

  const tintAt = (e: PointerEvent): Tint => {
    const box = wheel.current!.getBoundingClientRect();
    const x = e.clientX - (box.left + box.width / 2);
    const y = e.clientY - (box.top + box.height / 2);
    const hue = Math.round(((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360) % 360;
    const sat = Math.round(Math.min(1, Math.hypot(x, y) / ((box.width / 2) * REACH)) * 100);
    return { hue, sat };
  };

  const nearest = (t: Tint): number => {
    const p = place(t);
    let best = 0;
    tints.forEach((other, i) => {
      const q = place(other);
      const b = place(tints[best]);
      if (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(b.x - p.x, b.y - p.y)) best = i;
    });
    return best;
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const t = tintAt(e);
    sliding.current = nearest(t);
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(sliding.current, t);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (sliding.current !== null) onChange(sliding.current, tintAt(e));
  };
  const up = () => {
    sliding.current = null;
  };

  const keys = (i: number) => (e: KeyboardEvent) => {
    const t = tints[i];
    const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowDown: [0, -5], ArrowUp: [0, 5] }[e.key];
    if (!step) return;
    e.preventDefault();
    onChange(i, { hue: (t.hue + step[0] + 360) % 360, sat: Math.max(0, Math.min(100, t.sat + step[1])) });
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div ref={wheel} className="msg-wheel" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {tints.map((t, i) => {
          const p = place(t);
          const style = { left: `${p.x}%`, top: `${p.y}%`, "--msg-hue-stone": String(t.hue), "--msg-sat-stone": String(t.sat / 100) } as CSSProperties;
          return (
            <button
              key={i}
              type="button"
              className="msg-colors msg-wheel-handle"
              style={style}
              onKeyDown={keys(i)}
              aria-label={`${labels[i]} : teinte ${t.hue}°, intensité ${t.sat} %. Flèches pour régler.`}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {tints.map((t, i) => (
          <span key={i} className="flex items-center gap-1.5">
            <i className="msg-colors msg-wheel-dot" style={{ "--msg-hue-stone": String(t.hue), "--msg-sat-stone": String(t.sat / 100) } as CSSProperties} />
            {i + 1} {labels[i]}
          </span>
        ))}
      </div>
    </div>
  );
}
