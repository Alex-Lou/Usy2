import { useLayoutEffect, type CSSProperties } from "react";
import { useFestive } from "../../features/festive/festive";

/** Where the snowflakes start (left, in %), how big and how late: fixed, so it looks the same each time. */
const FLAKES: { left: number; size: number; delay: number; time: number }[] = [
  { left: 4, size: 5, delay: -1, time: 11 },
  { left: 12, size: 3, delay: -6, time: 14 },
  { left: 21, size: 4, delay: -3, time: 12 },
  { left: 30, size: 3, delay: -9, time: 15 },
  { left: 39, size: 5, delay: -4, time: 10 },
  { left: 48, size: 3, delay: -12, time: 13 },
  { left: 57, size: 4, delay: -2, time: 12 },
  { left: 66, size: 3, delay: -7, time: 16 },
  { left: 74, size: 5, delay: -5, time: 11 },
  { left: 83, size: 3, delay: -10, time: 14 },
  { left: 91, size: 4, delay: -8, time: 12 },
  { left: 97, size: 3, delay: -3, time: 15 },
];

/** The garland's bulbs, along the screen in %, each hung on the wire: its four loops dip to the middle. */
const BULBS = [3, 9.5, 16, 22.5, 29, 35.5, 42, 48.5, 55, 61.5, 68, 74.5, 81, 87.5, 94].map((x) => {
  const u = (x % 25) / 25;
  return { x, y: (2 + 14 * u * (1 - u)) * 1.4 }; // the wire's height there, in px (10 units: 14 px)
});

/**
 * 🎄 The Christmas look (Réglages › Ambiance de Noël), in MemoCat and in MemoChat: the colours on the
 * page, a garland of lights along the top, snow falling behind nothing that is touched (it never takes
 * a tap). Off: nothing here, nothing left on the page. In battery saving (html.lite) or with reduced
 * motion, the snow and the lights are still (see festive.css).
 */
export function FestiveLook() {
  const f = useFestive();
  const colors = f.christmas && f.colors;

  useLayoutEffect(() => {
    if (!colors) return;
    document.documentElement.dataset.festiveColors = "";
    return () => {
      delete document.documentElement.dataset.festiveColors;
    };
  }, [colors]);

  if (!f.christmas) return null;
  return (
    <>
      {f.snow && (
        <div className="fest-snow" aria-hidden="true">
          {FLAKES.map((k, i) => (
            <span
              key={i}
              className="fest-flake"
              style={{ left: `${k.left}%`, width: k.size, height: k.size, animationDelay: `${k.delay}s`, animationDuration: `${k.time}s`, "--fy": `${((i * 37) % 90) + 5}%` } as CSSProperties}
            />
          ))}
        </div>
      )}
      {f.lights && (
        <div className="fest-garland" aria-hidden="true">
          <svg viewBox="0 0 100 10" preserveAspectRatio="none" className="fest-wire">
            <path d="M0 2 Q12.5 9 25 2 Q37.5 9 50 2 Q62.5 9 75 2 Q87.5 9 100 2" />
          </svg>
          {BULBS.map((b, i) => (
            <span key={i} className={`fest-bulb fest-bulb-${(i % 3) + 1}`} style={{ left: `${b.x}%`, top: b.y, animationDelay: `${-(i % 5) * 0.5}s` }} />
          ))}
        </div>
      )}
    </>
  );
}
