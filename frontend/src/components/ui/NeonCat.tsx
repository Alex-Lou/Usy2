import { type CSSProperties, useState } from "react";

/** One drawing and blink of the cat (neon.css: 3.6s). */
const CYCLE_MS = 3600;

/**
 * 🐱 The neon cat, drawn line by line while something loads (styles/neon.css). The same paths are
 * in index.html (#neon-boot), the cat shown before any script: change both together.
 */
export function NeonCat({ size = 150 }: { size?: number }) {
  return (
    <svg className="neon-cat" viewBox="0 0 120 120" width={size} height={size} fill="none" aria-hidden="true">
      {/* head and ears, body, front paws, tail, nose and whiskers, eyes */}
      <path className="neon-draw" pathLength={1} d="M38 44 L40 20 L52 32 Q60 29 68 32 L80 20 L82 44 Q86 58 72 64 Q60 69 48 64 Q34 58 38 44 Z" />
      <path className="neon-draw neon-d2" pathLength={1} d="M47 64 C36 74 33 92 40 104 L80 104 C87 92 84 74 73 64" />
      <path className="neon-draw neon-d3" pathLength={1} d="M54 104 L54 92 M66 104 L66 92" />
      <path className="neon-draw neon-d3" pathLength={1} d="M80 102 C98 102 104 86 96 76 C93 72 88 74 90 78" />
      <path className="neon-draw neon-d4" pathLength={1} d="M58 52 L60 54 L62 52 M56 55 L44 53 M56 57 L45 59 M64 55 L76 53 M64 57 L75 59" />
      <ellipse className="neon-eye" cx="51.5" cy="46" rx="2.6" ry="3.2" />
      <ellipse className="neon-eye" cx="68.5" cy="46" rx="2.6" ry="3.2" />
    </svg>
  );
}

/**
 * The whole screen while the app gets ready: the cat, the app's name, what is happening
 * (« Chargement… », « Mise à jour… »). `over`: above everything else.
 */
export function NeonScreen({ app, what = "Chargement", over = false, leaving = false }: {
  app: "MemoCat" | "MemoChat";
  what?: string;
  over?: boolean;
  /** Fading out (the start-up screen, see BootSplash). */
  leaving?: boolean;
}) {
  // On the page's clock: one screen taking over from another (index.html's, then the ones here)
  // carries the drawing on where it was, instead of starting it over.
  const [at] = useState(() => `${-Math.round(performance.now() % CYCLE_MS)}ms`);
  const className = "neon-screen" + (app === "MemoChat" ? " neon-chat" : "") + (over ? " neon-over" : "") + (leaving ? " neon-leaving" : "");
  return (
    <div className={className} style={{ "--neon-at": at } as CSSProperties} role="status" aria-label={`${what}…`}>
      <NeonCat />
      <p className="neon-name">{app}</p>
      <p className="neon-what" aria-hidden="true">
        {what}
        <span className="neon-dots">
          <span />
          <span />
          <span />
        </span>
      </p>
    </div>
  );
}
