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
 * inside (black at the edge, emerald at heart). Polished: the glass has a thickness (darker
 * along the top, light leaving through the bottom of the pad and of each toe), clean
 * crescents of gloss, now and then a soft light gliding across it; pressed, it sinks and lights up.
 */
export function StonePawButton({ label, children, onClick }: { label: string; children: ReactNode; onClick: () => void }) {
  const id = useId().replace(/:/g, "");
  const stone = (part: string, opacity: number) => ({ stopColor: `var(--call-stone-${part})`, stopOpacity: opacity });
  const shine = (opacity: number) => ({ stopColor: "var(--call-paw-shine)", stopOpacity: opacity });
  const onToes = (draw: (x: number, y: number) => ReactNode) =>
    TOES.map(([x, y, turn]) => <g key={x} transform={`rotate(${turn} ${x} ${y})`}>{draw(x, y)}</g>);
  return (
    <button type="button" onClick={onClick} aria-label={label} className="call-stone">
      <svg viewBox="0 0 80 80" aria-hidden="true">
        <defs>
          {/* The glass: emerald at heart, black at the edge. */}
          <radialGradient id={`${id}b`} cx=".5" cy=".6" r=".64">
            <stop offset="0" style={stone("heart", 0.94)} />
            <stop offset=".5" style={stone("deep", 0.96)} />
            <stop offset="1" style={stone("edge", 0.99)} />
          </radialGradient>
          <radialGradient id={`${id}c`} cx=".3" cy=".36" r=".34">
            <stop offset="0" style={stone("heart", 0.4)} />
            <stop offset="1" style={stone("heart", 0)} />
          </radialGradient>
          {/* Pressed: the light at heart rises. */}
          <radialGradient id={`${id}p`} cx="40" cy="55" r="24" gradientUnits="userSpaceOnUse">
            <stop offset="0" style={stone("rim", 0.5)} />
            <stop offset="1" style={stone("light", 0)} />
          </radialGradient>
          {/* The rim: bright where the light falls and where it leaves, faint between. */}
          <linearGradient id={`${id}r`} gradientUnits="userSpaceOnUse" x1="16" y1="12" x2="62" y2="76">
            <stop offset="0" style={shine(0.85)} />
            <stop offset=".28" style={stone("rim", 0.16)} />
            <stop offset=".7" style={stone("rim", 0.08)} />
            <stop offset="1" style={stone("rim", 0.85)} />
          </linearGradient>
          {/* The thickness of the glass: darker along the top, lit along the bottom. */}
          <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={stone("edge", 0.75)} />
            <stop offset=".4" style={stone("edge", 0)} />
          </linearGradient>
          <linearGradient id={`${id}e`} x1="0" y1="0" x2="0" y2="1">
            <stop offset=".55" style={stone("rim", 0)} />
            <stop offset="1" style={stone("rim", 0.6)} />
          </linearGradient>
          {/* The gloss over the pad, and the glint that crosses the glass. */}
          <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={shine(0.44)} />
            <stop offset="1" style={shine(0)} />
          </linearGradient>
          <linearGradient id={`${id}w`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={shine(0)} />
            <stop offset=".3" style={shine(0.05)} />
            <stop offset=".5" style={shine(0.14)} />
            <stop offset=".7" style={shine(0.05)} />
            <stop offset="1" style={shine(0)} />
          </linearGradient>
          <clipPath id={`${id}k`}><Shape /></clipPath>
          <filter id={`${id}f`} x="-50%" y="-50%" width="200%" height="210%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" style={{ floodColor: "var(--call-stone-shadow)" }} />
          </filter>
          <filter id={`${id}a`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4.5" /></filter>
          <filter id={`${id}u`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.4" /></filter>
          <filter id={`${id}v`} x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="2.6" /></filter>
          <filter id={`${id}n`} x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".9" /></filter>
        </defs>
        {/* The light it casts on the bar, then the glass. */}
        <g filter={`url(#${id}a)`} style={{ fill: "var(--call-stone-light)" }} opacity=".2" transform="translate(0 3)"><Shape /></g>
        <g filter={`url(#${id}f)`} fill={`url(#${id}b)`}><Shape /></g>
        <g clipPath={`url(#${id}k)`}>
          <rect width="80" height="80" fill={`url(#${id}c)`} />
          <circle cx="40" cy="55" r="24" fill={`url(#${id}p)`} className="call-stone-press" />
          <g filter={`url(#${id}u)`} fill="none" stroke={`url(#${id}d)`} strokeWidth="5"><Shape /></g>
          <g filter={`url(#${id}u)`} fill="none" stroke={`url(#${id}e)`} strokeWidth="3.4"><Shape /></g>
          {/* Caustics gathered at the bottom of the pad and of each toe. */}
          <ellipse cx="40" cy="67" rx="13" ry="3.6" style={{ fill: "var(--call-stone-rim)" }} opacity=".42" filter={`url(#${id}v)`} />
          <path d="M23 66.5C29 69.6 35 70.2 40 69.8C45 70.2 51 69.6 57 66.5" fill="none" style={{ stroke: "var(--call-stone-rim)" }} strokeWidth=".9" strokeLinecap="round" opacity=".7" filter={`url(#${id}n)`} />
          {onToes((x, y) => <ellipse cx={x} cy={y + 4.6} rx="3" ry="1.4" style={{ fill: "var(--call-stone-rim)" }} opacity=".38" filter={`url(#${id}n)`} />)}
          {/* The gloss: a clean crescent over the pad, one on each toe, one glint. */}
          <path d="M19 50C22 39.5 31 34.2 40 34.2C49 34.2 57.2 38.6 60.2 46.2C53.6 41.6 47 39.8 40 39.8C32.2 39.8 24.6 43.2 19 50Z" fill={`url(#${id}s)`} />
          {onToes((x, y) => (
            <path d={`M${x - 3.5} ${y - 0.2}C${x - 3.3} ${y - 4} ${x - 1.2} ${y - 6} ${x + 0.9} ${y - 6.1}C${x - 0.7} ${y - 4.7} ${x - 1.9} ${y - 2.9} ${x - 3.5} ${y - 0.2}Z`}
              style={{ fill: "var(--call-paw-shine)" }} opacity=".42" />
          ))}
          <circle cx="47.5" cy="36.4" r=".75" className="call-paw-glint call-stone-glint" />
          <g transform="skewX(-22)"><rect width="40" height="80" fill={`url(#${id}w)`} className="call-stone-sweep" /></g>
        </g>
        <g fill="none" stroke={`url(#${id}r)`} strokeWidth=".85"><Shape /></g>
      </svg>
      <span className="call-stone-icon">{children}</span>
    </button>
  );
}
