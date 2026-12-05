import { useEffect, useLayoutEffect, type CSSProperties } from "react";
import { applyStyleColors, STYLE_PATTERNS, useCoupleStyle, type StyleBackground } from "../../features/couple/coupleStyle";
import { AssetImage } from "../AssetImage";

/** Readable text on a colour: dark on light accents, white on dark ones. */
export function onColor(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 160 ? "var(--color-on-light)" : "var(--color-on-accent)";
}

/**
 * MemoCat's style, chosen by the two of us (Style de MemoCat, see features/couple/coupleStyle.ts),
 * or the one being tried there: its colours on the page (each person's « Mes couleurs » still win),
 * its material, its background behind everything. In MemoCat's layout only: MemoChat keeps its own.
 */
export function SharedLook() {
  const { shown } = useCoupleStyle();

  useLayoutEffect(() => applyStyleColors(shown.colors), [shown.colors]);

  // Its material (see style.css): the cards, buttons and tags thicker and warmer.
  useLayoutEffect(() => {
    if (!shown.material) return;
    document.documentElement.dataset.material = shown.material;
    return () => {
      delete document.documentElement.dataset.material;
    };
  }, [shown.material]);

  // Tells the glass cards a background shows (see glass.css).
  const hasBackground = shown.background !== null;
  useEffect(() => {
    if (!hasBackground) return;
    document.documentElement.dataset.sharedBg = "";
    return () => {
      delete document.documentElement.dataset.sharedBg;
    };
  }, [hasBackground]);

  return <StyleBackdrop background={shown.background} />;
}

/** The background: its base (photo, gradient, plain colour), then its patterns over it. `inline`: inside its box (a preview), not behind the screen. */
export function StyleBackdrop({ background, inline = false }: { background: StyleBackground | null; inline?: boolean }) {
  if (!background) return null;
  const { base, pattern } = background;
  const mask = STYLE_PATTERNS.find((p) => p.id === pattern)?.mask;
  let vars: CSSProperties | undefined;
  if (base && base.kind !== "photo") {
    const [first, second] = base.kind === "gradient" ? [base.from, base.to] : [base.color, base.color];
    vars = {
      "--mc-bg-hue-1": String(first.hue),
      "--mc-bg-sat-1": String(first.sat / 100),
      "--mc-bg-hue-2": String(second.hue),
      "--mc-bg-sat-2": String(second.sat / 100),
    } as CSSProperties;
  }
  return (
    <div className={"mc-backdrop pointer-events-none inset-0 -z-10 overflow-hidden " + (inline ? "absolute" : "fixed")} style={vars} aria-hidden="true">
      {base?.kind === "photo" && <AssetImage key={base.assetId} assetId={base.assetId} className="mc-backdrop-photo" />}
      {(base?.kind === "gradient" || base?.kind === "plain") && <div className={`mc-backdrop-fill mc-backdrop-fill--${base.kind}`} />}
      {mask && <div className="mc-backdrop-pattern" style={{ maskImage: mask, WebkitMaskImage: mask }} />}
    </div>
  );
}
