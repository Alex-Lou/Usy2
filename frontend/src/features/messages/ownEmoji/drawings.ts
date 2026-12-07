/**
 * (☺) Our own emojis: the most used ones, drawn in the Cybwuji's neon line (a 0–120 frame, a soft
 * tint inside, cheeks, a shine). Shown in MemoChat in place of the phone's (OwnEmoji.tsx); the data
 * keeps the Unicode emoji, so notifications and older apps read it as before. The hands come from
 * Phosphor Icons (MIT, see NOTICE.md), redrawn in our neon. Constant drawings only, never anything received.
 */

const FACE = '<circle class="ln gl" cx="60" cy="60" r="40"/>';
const eyesOpen = (y = 54) => `<ellipse class="ey" cx="46" cy="${y}" rx="4.6" ry="6"/><ellipse class="ey" cx="74" cy="${y}" rx="4.6" ry="6"/>`;
const EYES_HAPPY = '<path class="ln" d="M38 54 q8 -9 16 0 M66 54 q8 -9 16 0"/>';
const EYES_CLOSED = '<path class="ln" d="M38 52 q8 8 16 0 M66 52 q8 8 16 0"/>';
const BLUSH = '<ellipse class="blush" cx="36" cy="68" rx="7" ry="4"/><ellipse class="blush" cx="84" cy="68" rx="7" ry="4"/>';
const heart = (x: number, y: number, s: number) =>
  `M${x} ${y + 7 * s} l${-7 * s} ${-6.5 * s} a${4 * s} ${4 * s} 0 0 1 ${7 * s} ${-4.6 * s} a${4 * s} ${4 * s} 0 0 1 ${7 * s} ${4.6 * s} z`;
const tear = (x: number, y: number) => `<path class="tear" d="M${x} ${y} q-5 8 0 11 q5 -3 0 -11 z"/>`;

/** One of ours: its hue, its drawing, and its name (said in words). */
export interface Drawing {
  hue: number;
  svg: string;
  name: string;
}

const D: Record<string, Drawing> = {
  "😂": { hue: 45, name: "rire", svg: FACE + EYES_HAPPY + '<path class="fl" d="M40 68 h40 q0 20 -20 20 q-20 0 -20 -20 z"/>' + tear(30, 54) + tear(90, 54) },
  "❤": { hue: 345, name: "cœur", svg: '<path class="ln gl" d="M60 96 L24 60 a18 18 0 0 1 36 -24 a18 18 0 0 1 36 24 z"/><path class="ln thin" d="M34 52 q2 -8 10 -10"/>' },
  "👍": { hue: 200, name: "pouce", svg: `<g transform="scale(.46875)"><path d="M80,104V208H32a8,8,0,0,1-8-8V112a8,8,0,0,1,8-8Z" class="tint"/><path class="line" d="M234,80.12A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0,0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.12ZM32,112H72v88H32ZM223.94,97l-12,96a8,8,0,0,1-7.94,7H88V105.89l36.71-73.43A24,24,0,0,1,144,56V80a8,8,0,0,0,8,8h64a8,8,0,0,1,7.94,9Z"/></g>` },
  "🔥": { hue: 22, name: "flamme", svg: '<path class="ln gl" d="M60 98 q-28 0 -28 -26 q0 -18 16 -30 q-2 12 8 16 q-4 -22 14 -38 q2 18 14 28 q14 12 6 30 q-6 20 -30 20 z"/><path class="ln spark" d="M60 92 q-12 0 -12 -12 q0 -8 8 -14 q2 8 8 8 q8 6 4 12 q-2 6 -8 6 z"/>' },
  "😡": { hue: 0, name: "fâché", svg: FACE + '<path class="ln" d="M36 44 l16 8 M84 44 l-16 8"/><circle class="ey" cx="46" cy="58" r="4.4"/><circle class="ey" cx="74" cy="58" r="4.4"/><path class="ln" d="M46 82 q14 -10 28 0"/><path class="ln thin" d="M90 22 l6 -6 M96 30 l8 -2 M86 16 l2 -8"/>' },
  "😭": { hue: 210, name: "pleure fort", svg: FACE + EYES_CLOSED + '<path class="fl" d="M44 72 q16 -6 32 0 q0 14 -16 14 q-16 0 -16 -14 z"/><path class="tear" d="M40 56 q-10 20 -6 40 h8 q-2 -20 4 -38 z"/><path class="tear" d="M80 56 q10 20 6 40 h-8 q2 -20 -4 -38 z"/>' },
  "😢": { hue: 215, name: "triste", svg: FACE + '<path class="ln" d="M38 46 l12 -4 M82 46 l-12 -4"/>' + eyesOpen(56) + '<path class="ln" d="M48 82 q12 -9 24 0"/>' + tear(80, 62) },
  "🥲": { hue: 45, name: "sourire-larme", svg: FACE + EYES_HAPPY + BLUSH + '<path class="ln" d="M44 74 q16 12 32 0"/>' + tear(82, 58) },
  "😍": { hue: 345, name: "amoureux", svg: FACE + `<path class="fl" d="${heart(46, 46, 1.3)}"/><path class="fl" d="${heart(74, 46, 1.3)}"/>` + BLUSH + '<path class="fl" d="M42 72 h36 q0 16 -18 16 q-18 0 -18 -16 z"/>' },
  "😘": { hue: 330, name: "bisou", svg: FACE + '<path class="ln" d="M38 54 q8 -9 16 0"/><circle class="ey" cx="74" cy="54" r="4.6"/>' + BLUSH + '<path class="ln" d="M58 70 q8 2 0 6 q8 2 0 6"/>' + `<path class="fl" d="${heart(90, 66, 1.1)}"/>` },
  "😮": { hue: 45, name: "surpris", svg: FACE + '<circle class="ln" cx="46" cy="54" r="7"/><circle class="ln" cx="74" cy="54" r="7"/><circle class="ey" cx="46" cy="54" r="2.6"/><circle class="ey" cx="74" cy="54" r="2.6"/><ellipse class="ln" cx="60" cy="80" rx="7" ry="9"/>' },
  "🙏": { hue: 40, name: "merci", svg: `<g transform="scale(.46875)"><path d="M229.66,197,197,229.66a8,8,0,0,1-11.31,0l-18.35-18.35,44-44,18.35,18.35A8,8,0,0,1,229.66,197ZM26.34,185.66a8,8,0,0,0,0,11.31L59,229.66a8,8,0,0,0,11.31,0l18.35-18.35-44-44Z" class="tint"/><path class="line" d="M235.32,180l-36.24-36.25L162.62,23.46A21.76,21.76,0,0,0,128,12.93,21.76,21.76,0,0,0,93.38,23.46L56.92,143.76,20.68,180a16,16,0,0,0,0,22.62l32.69,32.69a16,16,0,0,0,22.63,0L124.28,187a40.68,40.68,0,0,0,3.72-4.29,40.68,40.68,0,0,0,3.72,4.29L180,235.32a16,16,0,0,0,22.63,0l32.69-32.69A16,16,0,0,0,235.32,180ZM64.68,224,32,191.32l12.69-12.69,32.69,32.69ZM120,158.75a23.85,23.85,0,0,1-7,17L88.68,200,56,167.32l13.65-13.66a8,8,0,0,0,2-3.34l37-122.22A5.78,5.78,0,0,1,120,29.78Zm23,17a23.85,23.85,0,0,1-7-17v-129a5.78,5.78,0,0,1,11.31-1.68l37,122.22a8,8,0,0,0,2,3.34l14.49,14.49-33.4,32ZM191.32,224l-12.56-12.57,33.39-32L224,191.32Z"/></g>` },
  "😊": { hue: 45, name: "sourire", svg: FACE + EYES_HAPPY + BLUSH + '<path class="ln" d="M44 72 q16 14 32 0"/>' },
  "😅": { hue: 45, name: "gêné", svg: FACE + EYES_HAPPY + '<path class="fl" d="M42 70 h36 q0 14 -18 14 q-18 0 -18 -14 z"/><path class="tear" d="M88 26 q-6 10 0 14 q6 -4 0 -14 z"/>' },
  "🥺": { hue: 45, name: "s'il te plaît", svg: FACE + '<path class="ln" d="M36 44 l12 4 M84 44 l-12 4"/><circle class="ey" cx="46" cy="58" r="8"/><circle class="ey" cx="74" cy="58" r="8"/><circle class="pupil" cx="46" cy="59" r="4.6"/><circle class="pupil" cx="74" cy="59" r="4.6"/><circle class="ey" cx="44" cy="56" r="1.6"/><circle class="ey" cx="72" cy="56" r="1.6"/><path class="ln" d="M52 82 q8 -5 16 0"/>' },
  "👏": { hue: 35, name: "bravo", svg: `<g transform="scale(.46875)"><path d="M199,187.76h0A71.67,71.67,0,0,0,190.34,140l-20.2-35a18,18,0,0,0-31.55,17.26L114.71,81A18,18,0,1,0,83.54,99L77.81,89,65.1,67A18,18,0,1,1,96.28,49L102,59a18,18,0,1,1,31.17-18l24.23,42a18,18,0,0,1,31.2-18l21.11,36.57A72,72,0,0,1,199,187.76Z" class="tint"/><path class="line" d="M160.22,24V8a8,8,0,0,1,16,0V24a8,8,0,0,1-16,0ZM196.1,41a7.91,7.91,0,0,0,4.17,1.17,8,8,0,0,0,6.84-3.83l8-13.11a8,8,0,0,0-13.68-8.33l-8,13.1A8,8,0,0,0,196.1,41Zm47.51,12.59a8,8,0,0,0-10.08-5.16l-15.06,4.85a8,8,0,0,0,2.46,15.62,8.15,8.15,0,0,0,2.46-.39l15.05-4.85A8,8,0,0,0,243.61,53.55ZM217,97.58a80.22,80.22,0,0,1-10.22,94c-.34,1.73-.72,3.46-1.19,5.18A80.17,80.17,0,0,1,58.77,216L23.5,155a26,26,0,0,1,19.24-38.79l-3-5.2a26,26,0,0,1,19.2-38.78L58.24,71A26,26,0,0,1,95.47,36.53,26.06,26.06,0,0,1,140.3,37l12.26,21.2A26.07,26.07,0,0,1,195.81,61ZM109.07,55l0,0h0l25,43.17a26,26,0,0,1,17.33-10L126.42,45a10,10,0,1,0-17.35,10ZM72.12,63l6.46,11.17a26.05,26.05,0,0,1,17.32-10L89.45,53A10,10,0,1,0,72.12,63Zm111.54,81-20.22-35a10,10,0,0,0-17.74,9.25L158.3,140a8,8,0,0,1-13.87,8l-36.5-63A10,10,0,1,0,90.58,95l26.05,45a8,8,0,0,1-13.87,8L71,93h0l0,0a10,10,0,0,0-17.33,10l35.22,61A8,8,0,0,1,75,172L54.72,137a10,10,0,0,0-17.34,10l35.27,61a64.12,64.12,0,0,0,117.42-15.44A63.52,63.52,0,0,0,183.66,144Zm19.41-38.42L181.93,69A10,10,0,0,0,164.55,79l33,57.05A80.2,80.2,0,0,1,207,161.51,64.23,64.23,0,0,0,203.07,105.58Z"/></g>` },
};
/** Other ways of writing the same ones. */
const ALIAS: Record<string, string> = { "😠": "😡" };

/** Ours for this emoji, if we have one (its colour variants and the invisible selector aside). */
export function drawingOf(emoji: string): Drawing | null {
  const bare = emoji.replace(/\uFE0F/g, "");
  return D[ALIAS[bare] ?? bare] ?? null;
}
