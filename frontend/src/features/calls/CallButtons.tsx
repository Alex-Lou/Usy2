import { useId, type ReactNode } from "react";

/**
 * The call's buttons: round glass for the controls (mute, camera…), a glossy glass paw for
 * the main gestures (accept, decline, hang up). The look is in styles/calls.css, the colours
 * in tokens.css (--call-*).
 */
export function GlassButton({ label, children, on = false, size = "md", onClick, showLabel = true }: {
  label: string;
  children: ReactNode;
  /** A switch that is on (mute, camera off…): the glass turns light. */
  on?: boolean;
  size?: "sm" | "md";
  onClick: () => void;
  showLabel?: boolean;
}) {
  return (
    <div className="call-control">
      <button type="button" onClick={onClick} aria-label={label} aria-pressed={on || undefined} className={`call-glass call-glass--${size} press` + (on ? " call-glass--on" : "")}>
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
