/*
 * 🔋 Économie de batterie: on a modest phone (little memory, few cores, or the phone's own data
 * saver), or when asked (MemoChat › Options), the app does less work all the time: the looping
 * animations play once and rest, no blur behind panels, no light following the phone's tilt, the
 * living scene is a still picture and the companion runs at 20 images a second. Nothing is taken
 * away. Per device. On « auto », also while the battery is low (20 % or less, not charging): back
 * to normal once charging or above 30 %.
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
/** The battery is low now (lowBattery()). */
let low = false;

const decide = (c: LiteChoice) => c === "on" || (c === "auto" && (weakPhone() || low));

/** Whether the app saves the battery now. */
export function liteOn(): boolean {
  if (on === null) on = decide(liteChoice());
  return on;
}

interface Battery extends EventTarget {
  level: number;
  charging: boolean;
}

let watchingBattery = false;

/** Low battery follows the phone (where it tells: Android's browser and apps). */
function watchBattery(): void {
  const n = navigator as Navigator & { getBattery?: () => Promise<Battery> };
  if (watchingBattery || !n.getBattery) return;
  watchingBattery = true;
  void n
    .getBattery()
    .then((b) => {
      const check = () => {
        const next = !b.charging && (low ? b.level <= 0.3 : b.level <= 0.2);
        if (next === low) return;
        low = next;
        on = decide(liteChoice());
        document.documentElement.classList.toggle("lite", on);
      };
      check();
      b.addEventListener("levelchange", check);
      b.addEventListener("chargingchange", check);
    })
    .catch(() => {});
}

/** The page wears it (html.lite, styles/global.css). */
export function applyLite(): void {
  document.documentElement.classList.toggle("lite", liteOn());
  watchBattery();
}

/** Chosen in Options (on this phone); the scene and the companion follow at their next start. */
export function setLite(choice: LiteChoice): void {
  try {
    if (choice === "auto") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* private browsing: for this time only */
  }
  on = decide(choice);
  applyLite();
}
