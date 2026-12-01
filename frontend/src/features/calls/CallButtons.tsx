import { useId, type ReactNode } from "react";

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

export function PawButton({ tone, label, children, size = "md", onClick }: {
  tone: "accept" | "decline";
  label: string;
  children: ReactNode;
  size?: "sm" | "md";
  onClick: () => void;
}) {
  const id = useId().replace(/:/g, "");
  const color = (part: string) => ({ stopColor: `var(--call-${tone}${part})` });
  return (
    <div className="call-control">
      <button type="button" onClick={onClick} aria-label={label} className={`call-paw call-paw--${size} call-paw--${tone} press`}>
        <svg viewBox="0 0 80 80" aria-hidden="true">
          <defs>
            <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="10" y2="72">
              <stop offset="0" style={color("-hi")} />
              <stop offset=".55" style={color("")} />
              <stop offset="1" style={color("-lo")} />
            </linearGradient>
            <radialGradient id={`${id}s`} cx=".5" cy=".3" r=".6">
              <stop offset="0" style={{ stopColor: "var(--call-paw-shine)", stopOpacity: 0.42 }} />
              <stop offset=".75" style={{ stopColor: "var(--call-paw-shine)", stopOpacity: 0 }} />
            </radialGradient>
            <clipPath id={`${id}k`}><Shape /></clipPath>
            <filter id={`${id}f`} x="-40%" y="-40%" width="180%" height="190%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" style={{ floodColor: `var(--call-${tone}-glow)` }} />
            </filter>
          </defs>
          <g filter={`url(#${id}f)`} fill={`url(#${id}g)`}><Shape /></g>
          <g clipPath={`url(#${id}k)`}>
            <ellipse cx="38" cy="42" rx="20" ry="8" fill={`url(#${id}s)`} />
            {TOES.map(([x, y]) => <ellipse key={x} cx={x - 1} cy={y - 3.5} rx="3.4" ry="2.4" className="call-paw-glint" />)}
          </g>
          <g className="call-paw-edge"><Shape fill="none" /></g>
        </svg>
        <span className="call-paw-icon">{children}</span>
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
