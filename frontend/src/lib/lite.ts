/*
 * 🔋 Économie de batterie: on a modest phone (little memory, few cores, or the phone's own data
 * saver), or when asked (MemoChat › Options), the app does less work all the time: the looping
 * animations play once and rest, no blur behind panels, no light following the phone's tilt, the
 * living scene is a still picture and the companion runs at 20 images a second. Nothing is taken
 * away. Per device.
 */
export type LiteChoice = "auto" | "on" | "off";

const KEY = "memocat.lite";

export function liteChoice(): LiteChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === "on" || v === "off" ? v : "auto";
  } catch {
    return "auto";
  }
}

/** A modest phone: 4 GB of memory or less, 4 cores or fewer, or its data saver on. */
export function weakPhone(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (n.deviceMemory !== undefined && n.deviceMemory <= 4) || (n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 4) || !!n.connection?.saveData;
}

let on: boolean | null = null;

/** Whether the app saves the battery now. */
export function liteOn(): boolean {
  if (on === null) {
    const c = liteChoice();
    on = c === "on" || (c === "auto" && weakPhone());
  }
  return on;
}

/** The page wears it (html.lite, styles/global.css). */
export function applyLite(): void {
  document.documentElement.classList.toggle("lite", liteOn());
}

/** Chosen in Options (on this phone); the scene and the companion follow at their next start. */
export function setLite(choice: LiteChoice): void {
  try {
    if (choice === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* private browsing: for this time only */
  }
  on = choice === "on" || (choice === "auto" && weakPhone());
  applyLite();
}
