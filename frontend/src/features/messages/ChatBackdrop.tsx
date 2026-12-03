import type { CSSProperties } from "react";
import { AssetImage } from "../../components/AssetImage";
import { PATTERNS, type BackgroundBase, type MessageBackground } from "./messageBackground";

/**
 * My own MemoChat background (see messageBackground.ts), behind everything of the screen it is
 * put in (a .msg-app): its base, then its patterns over it. Nothing when none is chosen:
 * MemoChat's own shows (under the patterns too, when there are only patterns).
 */
export function ChatBackdrop({ background }: { background: MessageBackground | null }) {
  if (!background) return null;
  const { base, pattern } = background;
  const mask = PATTERNS.find((p) => p.id === pattern)?.mask;
  return (
    <div className="msg-backdrop" style={base ? tints(base) : undefined} aria-hidden="true">
      {base?.kind === "photo" && <AssetImage key={base.assetId} assetId={base.assetId} className="msg-backdrop-photo" />}
      {(base?.kind === "gradient" || base?.kind === "plain") && <div className={`msg-backdrop-fill msg-backdrop-fill--${base.kind}`} />}
      {mask && <div className="msg-backdrop-pattern" style={{ maskImage: mask, WebkitMaskImage: mask }} />}
    </div>
  );
}

/** Its colours, for tokens.css (set on .msg-backdrop itself, where they are turned into colours). */
function tints(base: BackgroundBase): CSSProperties | undefined {
  if (base.kind === "photo") return undefined;
  const [first, second] = base.kind === "gradient" ? [base.from, base.to] : [base.color, base.color];
  return {
    "--msg-bg-hue-1": String(first.hue),
    "--msg-bg-sat-1": String(first.sat / 100),
    "--msg-bg-hue-2": String(second.hue),
    "--msg-bg-sat-2": String(second.sat / 100),
  } as CSSProperties;
}
