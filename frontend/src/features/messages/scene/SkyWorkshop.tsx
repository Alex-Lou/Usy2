import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/ui/Icon";
import { BRIGHT, MAX_LINES, MAX_STARS, type SkyFigure, type SkyStar } from "./sky";

/**
 * (✦) The workshop where I draw my own constellation (Options › Scène vivante › Dessiner), over the
 * whole screen: touch the sky to put a star; touch it again to make it brighter (then fainter);
 * touch a star then another to join them; a long press takes one away. A name, « Garder »: it
 * joins « Les tiennes ». The sky is square, as the scene shows the figure (its shape kept). Still
 * (nothing moves), so nothing to slow down when the phone asks for less motion.
 */

const LONG_MS = 550, HIT_PX = 22;
// A few faint stars behind, always the same.
const DUST = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.618034) % 1, y: (i * 0.377 + 0.13 * Math.sin(i) + 1) % 1, r: 0.0016 + (i % 4) * 0.0008 }));

interface Drawing {
  stars: SkyStar[];
  lines: [number, number][];
}

export function SkyWorkshop({ onClose, onKeep }: { onClose: () => void; onKeep: (f: SkyFigure) => void }) {
  const [d, setD] = useState<Drawing>({ stars: [], lines: [] });
  const [sel, setSel] = useState(-1);
  const [history, setHistory] = useState<Drawing[]>([]);
  const [name, setName] = useState("");
  const press = useRef<{ hit: number; x: number; y: number; timer: number } | null>(null);
  useEffect(() => () => window.clearTimeout(press.current?.timer), []);
  // The phone's back button / Échap closes it (the drawing is not kept).
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);

  const change = (next: Drawing) => {
    setHistory((h) => [...h.slice(-39), d]);
    setD(next);
  };
  const removeStar = (i: number) => {
    change({
      stars: d.stars.filter((_, k) => k !== i),
      lines: d.lines.filter((l) => !l.includes(i)).map((l) => l.map((v) => (v > i ? v - 1 : v)) as [number, number]),
    });
    setSel(-1);
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const hit = d.stars.findIndex((s) => Math.hypot((s.x - x) * r.width, (s.y - y) * r.height) < HIT_PX);
    window.clearTimeout(press.current?.timer);
    press.current = {
      hit, x, y,
      timer: window.setTimeout(() => {
        if (hit >= 0) removeStar(hit);
        press.current = null;
      }, LONG_MS),
    };
  };
  const up = () => {
    const p = press.current;
    if (!p) return;
    window.clearTimeout(p.timer);
    press.current = null;
    const { hit, x, y } = p;
    if (hit < 0) {
      if (d.stars.length >= MAX_STARS || x < 0 || x > 1 || y < 0 || y > 1) return;
      change({ ...d, stars: [...d.stars, { x, y, b: BRIGHT[1] }] });
      setSel(-1);
    } else if (sel < 0) setSel(hit);
    else if (sel === hit) {
      const s = d.stars[hit], b = BRIGHT[(BRIGHT.indexOf(s.b) + 1) % BRIGHT.length];
      change({ ...d, stars: d.stars.map((v, k) => (k === hit ? { ...v, b } : v)) });
      setSel(-1);
    } else {
      const known = d.lines.some(([a, b]) => (a === sel && b === hit) || (a === hit && b === sel));
      if (!known && d.lines.length < MAX_LINES) change({ ...d, lines: [...d.lines, [sel, hit]] });
      setSel(-1);
    }
  };
  const cancelPress = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
  };
  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    setHistory((h) => h.slice(0, -1));
    setD(last);
    setSel(-1);
  };

  const n = d.stars.length;
  const hint = !n
    ? "Touche le ciel pour poser ta première étoile."
    : sel >= 0
      ? "Touche une autre étoile pour les relier, ou la même pour changer son éclat."
      : n < 2
        ? "Pose d'autres étoiles. Touche une étoile pour la choisir."
        : `Touche une étoile puis une autre pour les relier. Appui long : l'enlever. (${n}/${MAX_STARS})`;
  const canKeep = n >= 2 && d.lines.length > 0;
  const star = { fill: "var(--msg-scene-hi)" };

  return createPortal(
    <div className="msg-app fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Dessiner ta constellation">
      <div className="msg-bar flex shrink-0 items-center gap-2 px-2 py-2">
        <button type="button" onClick={onClose} aria-label="Fermer sans garder" className="grid h-11 w-11 place-items-center rounded-full press">
          <Icon name="x" size={20} />
        </button>
        <div className="min-w-0">
          <p className="text-[15px] font-bold">Ta constellation</p>
          <p className="text-xs text-text-muted">pose tes étoiles, relie-les</p>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-4 pt-3">
        <svg
          viewBox="0 0 1 1"
          className="msg-field aspect-square w-full max-w-[min(28rem,55dvh)] touch-none select-none rounded-3xl"
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={cancelPress}
          onPointerLeave={cancelPress}
          onContextMenu={(e) => e.preventDefault()}
        >
          {DUST.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} style={star} opacity={0.35} />
          ))}
          {d.lines.map(([a, b], i) => (
            <line key={i} x1={d.stars[a].x} y1={d.stars[a].y} x2={d.stars[b].x} y2={d.stars[b].y} style={{ stroke: "var(--msg-scene-hi)" }} strokeWidth={0.005} strokeLinecap="round" opacity={0.6} />
          ))}
          {d.stars.map((s, i) => (
            <g key={i}>
              <circle cx={s.x} cy={s.y} r={0.012 + s.b * 0.022} style={{ fill: "var(--msg-scene-her)" }} opacity={0.22} />
              <circle cx={s.x} cy={s.y} r={0.004 + s.b * 0.008} style={star} />
              {i === sel && <circle cx={s.x} cy={s.y} r={0.04} fill="none" style={{ stroke: "var(--msg-scene-hi)" }} strokeWidth={0.004} strokeDasharray="0.012 0.012" />}
            </g>
          ))}
        </svg>
        <p className="mt-2 min-h-[2.5rem] w-full max-w-[28rem] text-[12.5px] text-text-muted">{hint}</p>
        <div className="flex w-full max-w-[28rem] gap-1.5">
          <button type="button" onClick={undo} disabled={!history.length} className="msg-field flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold press disabled:opacity-40">
            <Icon name="undo" size={13} />
            Annuler
          </button>
          <button type="button" onClick={() => (change({ stars: [], lines: [] }), setSel(-1))} disabled={!n} className="msg-field flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold press disabled:opacity-40">
            <Icon name="eraser" size={13} />
            Tout effacer
          </button>
        </div>
      </div>
      <div className="msg-bar msg-savebar flex shrink-0 gap-2 px-4 pt-2.5">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={24}
          placeholder="Son nom (ex. Nous deux)"
          aria-label="Son nom"
          className="msg-field min-w-0 flex-1 rounded-full px-4 py-2 text-[14px] outline-none"
        />
        <button type="button" disabled={!canKeep} onClick={() => onKeep({ name: name.trim() || "Ma constellation", stars: d.stars, lines: d.lines })} className="msg-cta rounded-full px-4 py-2 text-[14px] font-bold press disabled:opacity-45">
          Garder
        </button>
      </div>
    </div>,
    document.body,
  );
}
