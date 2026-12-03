/**
 * WuOS, our launcher (contract v1: docs/famille.md in the WuOS repository): on a phone where it is
 * installed, « Mettre à jour » goes through it (it fetches and installs our apps). MemoCat and
 * MemoChat keep their own look: they do not follow WuOS's theme. Through the apps' own module
 * (android/<app>/.../WuosPlugin.java); nothing without WuOS, in a browser, or in an older app.
 */

interface WuosPlugin {
  update(): Promise<{ ok?: boolean }>;
}

let bridge: Promise<{ plugin: WuosPlugin } | null> | null = null;

/** The module, in the apps that have it (since this change), else null. Wrapped: a plugin is not a promise's value. */
function wuos(): Promise<{ plugin: WuosPlugin } | null> {
  bridge ??= import("@capacitor/core")
    .then(({ Capacitor, registerPlugin }) => (Capacitor.isPluginAvailable("Wuos") ? { plugin: registerPlugin<WuosPlugin>("Wuos") } : null))
    .catch(() => null);
  return bridge;
}

/** « Mettre à jour » through WuOS; false when WuOS is not there (then the app's own way). */
export async function updateThroughWuos(): Promise<boolean> {
  const own = await wuos();
  if (!own) return false;
  try {
    return (await own.plugin.update()).ok === true;
  } catch {
    return false;
  }
}
