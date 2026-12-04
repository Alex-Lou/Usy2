import { useId, useState, type CSSProperties, type ReactNode } from "react";

/**
 * The call's buttons: round glass for the controls (mute, camera…), a glossy glass paw for
 * the main gestures (accept, decline, hang up), a dark emerald glass paw in the bar. The look is in styles/calls.css, the colours
 * in tokens.css (--call-*).
 */
export function GlassButton({ label, children, on = false, onClick, showLabel = true }: {
  label: string;
  children: ReactNode;
  /** A switch that is on (mute, camera off…): the glass turns light. */
  on?: boolean;
  onClick: () => void;
  showLabel?: boolean;
}) {
  return (
    <div className="call-control">
      <button type="button" onClick={onClick} aria-label={label} aria-pressed={on || undefined} className={"call-glass call-glass--md press" + (on ? " call-glass--on" : "")}>
        {children}
      </button>
      {showLabel && <span className="call-label" aria-hidden="true">{label}</span>}
    </div>
  );
}

/** The paw: the pad (with its icon) and four toes, one glossy glass shape. */
const PAD = "M40 31C53.5 31 67 43.5 67 56.5C67 68 56.5 73.5 40 71.5C23.5 73.5 13 68 13 56.5C13 43.5 26.5 31 40 31Z";
const TOES: [number, number, number][] = [[14.5, 30, -30], [28.5, 17.5, -10], [51.5, 17.5, 10], [65.5, 30, 30]];

function Shape(props: { fill?: string }) {
  return (
    <>
      <path d={PAD} {...props} />
      {TOES.map(([x, y, turn]) => <ellipse key={x} cx={x} cy={y} rx="5.2" ry="6.9" transform={`rotate(${turn} ${x} ${y})`} {...props} />)}
    </>
  );
}

/** Fine sparkles held in the paw's glass: [x, y, radius, delay in s] (inside the pad and the toes). */
const SPARKLES: [number, number, number, number][] = [
  [26, 46, 0.55, 0], [33, 41, 0.4, 1.1], [47, 40, 0.5, 0.5], [54, 47, 0.45, 1.7], [22, 56, 0.4, 2.2],
  [58, 57, 0.55, 0.8], [35, 62, 0.35, 1.4], [46, 64, 0.45, 2.6], [40, 37, 0.35, 2], [30, 52, 0.3, 0.3],
  [51, 53, 0.3, 1.9], [15, 29, 0.35, 0.9], [29, 16, 0.4, 1.6], [52, 17, 0.35, 0.2], [65, 28, 0.4, 2.4],
];
/** The burst when pressed: [angle in deg, distance in px, size in px]. */
const BURST: [number, number, number][] = [
  [-90, 40, 4], [-60, 34, 3], [-30, 42, 3.5], [0, 36, 3], [30, 40, 4], [60, 32, 3], [90, 38, 3.5],
  [120, 34, 3], [150, 42, 4], [180, 36, 3], [210, 40, 3.5], [240, 32, 3],
];

/** A light touch felt under the finger (where the phone can), then a firmer one when it is done. */
function buzz(ms: number) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    // no vibration here
  }
}

export function PawButton({ tone, label, children, size = "md", onClick }: {
  tone: "accept" | "decline";
  label: string;
  children: ReactNode;
  size?: "sm" | "md";
  onClick: () => void;
}) {
  const id = useId().replace(/:/g, "");
  const [burst, setBurst] = useState(0);
  const color = (part: string, opacity = 1) => ({ stopColor: `var(--call-${tone}${part})`, stopOpacity: opacity });
  const shine = (opacity: number) => ({ stopColor: "var(--call-paw-shine)", stopOpacity: opacity });
  const press = () => {
    buzz(10);
    setBurst((n) => n + 1);
  };
  const click = () => {
    buzz(28);
    onClick();
  };
  return (
    <div className="call-control">
      <button type="button" onPointerDown={press} onClick={click} aria-label={label} className={`call-paw call-paw--${size} call-paw--${tone}`}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            {/* The glass: its colour, deeper at the bottom, a little see-through. */}
            <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="10" y2="72">
              <stop offset="0" style={color("-hi", 0.92)} />
              <stop offset=".55" style={color("", 0.9)} />
              <stop offset="1" style={color("-lo", 0.96)} />
            </linearGradient>
            {/* Light through the glass, gathered at the bottom of the pad. */}
            <radialGradient id={`${id}c`} cx=".55" cy=".92" r=".42">
              <stop offset="0" style={color("-hi", 0.85)} />
              <stop offset=".6" style={color("-hi", 0.12)} />
              <stop offset="1" style={color("-hi", 0)} />
            </radialGradient>
            {/* The gloss: a clean band of light across the top of the pad. */}
            <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={shine(0.62)} />
              <stop offset="1" style={shine(0)} />
            </linearGradient>
            {/* The rim: bright where the light falls, faint below. */}
            <linearGradient id={`${id}r`} gradientUnits="userSpaceOnUse" x1="14" y1="14" x2="66" y2="74">
              <stop offset="0" style={shine(0.9)} />
              <stop offset=".35" style={shine(0.2)} />
              <stop offset=".75" style={shine(0.08)} />
              <stop offset="1" style={shine(0.5)} />
            </linearGradient>
            <linearGradient id={`${id}t`} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" style={shine(0)} />
              <stop offset=".6" style={shine(0.75)} />
              <stop offset="1" style={shine(0)} />
            </linearGradient>
            <clipPath id={`${id}k`}><Shape /></clipPath>
            <filter id={`${id}f`} x="-40%" y="-40%" width="180%" height="190%">
              <feDropShadow dx="0" dy="7" stdDeviation="7" style={{ floodColor: `var(--call-${tone}-glow)` }} />
              <feDropShadow dx="0" dy="2" stdDeviation="2" style={{ floodColor: "var(--call-shadow)" }} />
            </filter>
            <filter id={`${id}b`}><feGaussianBlur stdDeviation="1.3" /></filter>
          </defs>
          <g filter={`url(#${id}f)`} fill={`url(#${id}g)`}><Shape /></g>
          <g clipPath={`url(#${id}k)`}>
            <rect width="80" height="80" fill={`url(#${id}c)`} />
            <g filter={`url(#${id}b)`} fill="none" className="call-paw-depth" strokeWidth="3.4"><Shape /></g>
            <path d="M18 47C20 38 29 33 40 33C51 33 60 38 62 47C55 42 47 40.5 40 40.5C33 40.5 25 42 18 47Z" fill={`url(#${id}s)`} />
            {SPARKLES.map(([x, y, r, delay]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} className="call-paw-sparkle" style={{ animationDelay: `${delay}s` }} />
            ))}
            {TOES.map(([x, y, turn]) => (
              <path key={x} d={`M${x - 3.6} ${y + 1}C${x - 3.4} ${y - 3} ${x - 1.4} ${y - 5.4} ${x + 0.6} ${y - 5.6}`} transform={`rotate(${turn} ${x} ${y})`}
                fill="none" stroke={`url(#${id}t)`} strokeWidth="1" strokeLinecap="round" />
            ))}
          </g>
          <g fill="none" stroke={`url(#${id}r)`} strokeWidth="1"><Shape /></g>
        </svg>
        <span className="call-paw-icon">{children}</span>
        {burst > 0 && (
          <span key={burst} className="call-paw-burst" aria-hidden="true">
            <b className="call-paw-ripple" />
            {BURST.map(([angle, distance, dot]) => (
              <i key={angle} style={{ "--a": `${angle}deg`, "--d": `${distance}px`, "--s": `${dot}px` } as CSSProperties} />
            ))}
          </span>
        )}
      </button>
      <span className="call-label" aria-hidden="true">{label}</span>
    </div>
  );
}

/**
 * The call buttons of the conversation's bar: the same paw, in dark emerald glass lit from
 * inside (black at the edge, emerald at heart), fine highlights fading at both ends.
 */
export function StonePawButton({ label, children, onClick }: { label: string; children: ReactNode; onClick: () => void }) {
  const id = useId().replace(/:/g, "");
  const stone = (part: string, opacity: number) => ({ stopColor: `var(--call-stone-${part})`, stopOpacity: opacity });
  const shine = (opacity: number) => ({ stopColor: "var(--call-paw-shine)", stopOpacity: opacity });
  return (
    <button type="button" onClick={onClick} aria-label={label} className="call-stone press">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <defs>
          <radialGradient id={`${id}b`} cx=".5" cy=".58" r=".62">
            <stop offset="0" style={stone("heart", 0.9)} />
            <stop offset=".55" style={stone("deep", 0.94)} />
            <stop offset="1" style={stone("edge", 0.97)} />
          </radialGradient>
          <radialGradient id={`${id}g`} cx=".6" cy=".95" r=".48">
            <stop offset="0" style={stone("light", 0.7)} />
            <stop offset=".6" style={stone("light", 0.12)} />
            <stop offset="1" style={stone("light", 0)} />
          </radialGradient>
          <radialGradient id={`${id}c`} cx=".32" cy=".4" r=".32">
            <stop offset="0" style={stone("heart", 0.35)} />
            <stop offset="1" style={stone("heart", 0)} />
          </radialGradient>
          <linearGradient id={`${id}r`} gradientUnits="userSpaceOnUse" x1="14" y1="14" x2="66" y2="74">
            <stop offset="0" style={shine(0.75)} />
            <stop offset=".3" style={stone("rim", 0.12)} />
            <stop offset=".72" style={stone("rim", 0.1)} />
            <stop offset="1" style={stone("rim", 0.75)} />
          </linearGradient>
          <linearGradient id={`${id}e`} x1="0" y1="0" x2="0" y2="1">
            <stop offset=".5" style={stone("light", 0)} />
            <stop offset="1" style={stone("light", 0.55)} />
          </linearGradient>
          <linearGradient id={`${id}h`} gradientUnits="userSpaceOnUse" x1="19" y1="48" x2="39" y2="34">
            <stop offset="0" style={shine(0)} />
            <stop offset=".55" style={shine(0.8)} />
            <stop offset="1" style={shine(0)} />
          </linearGradient>
          <linearGradient id={`${id}t`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" style={shine(0)} />
            <stop offset=".6" style={shine(0.7)} />
            <stop offset="1" style={shine(0)} />
          </linearGradient>
          <clipPath id={`${id}k`}><Shape /></clipPath>
          <filter id={`${id}f`} x="-40%" y="-40%" width="180%" height="190%">
            <feDropShadow dx="0" dy="6" stdDeviation="5" style={{ floodColor: "var(--call-stone-shadow)" }} />
            <feDropShadow dx="0" dy="3" stdDeviation="5" style={{ floodColor: "var(--call-stone-heart)", floodOpacity: 0.16 }} />
          </filter>
          <filter id={`${id}s`}><feGaussianBlur stdDeviation="1.1" /></filter>
        </defs>
        <g filter={`url(#${id}f)`} fill={`url(#${id}b)`}><Shape /></g>
        <g clipPath={`url(#${id}k)`}>
          <rect width="80" height="80" fill={`url(#${id}c)`} />
          <rect width="80" height="80" fill={`url(#${id}g)`} />
          <g filter={`url(#${id}s)`} fill="none" stroke={`url(#${id}e)`} strokeWidth="3.2"><Shape /></g>
          <path d="M19.5 47.5C22.5 40 30 34.6 38 34" fill="none" stroke={`url(#${id}h)`} strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="41.5" cy="34.4" r=".7" className="call-paw-glint call-stone-glint" />
          {TOES.map(([x, y, turn]) => (
            <path key={x} d={`M${x - 3.6} ${y + 1}C${x - 3.4} ${y - 3} ${x - 1.4} ${y - 5.4} ${x + 0.6} ${y - 5.6}`} transform={`rotate(${turn} ${x} ${y})`}
              fill="none" stroke={`url(#${id}t)`} strokeWidth=".9" strokeLinecap="round" />
          ))}
        </g>
        <g fill="none" stroke={`url(#${id}r)`} strokeWidth=".9"><Shape /></g>
      </svg>
      <span className="call-stone-icon">{children}</span>
    </button>
  );
}
