/**
 * WuOS, our launcher (contract v1: docs/famille.md in the WuOS repository): on a phone where it is
 * installed, « Mettre à jour » goes through it (it fetches and installs our apps), and its vault
 * (§3) keeps the account's name and password when « Retenir mon mot de passe MemoCat » is on in
 * WuOS: the login is filled in, never sent alone. MemoCat and MemoChat keep their own look: they
 * do not follow WuOS's theme. Through the apps' own module (android/<app>/.../WuosPlugin.java),
 * which talks only to the real WuOS; nothing without WuOS, in a browser, or in an older app.
 */

interface WuosPlugin {
  update(): Promise<{ ok?: boolean }>;
  credentials(): Promise<{ username?: string; password?: string }>;
  remember(options: { username: string; password: string }): Promise<{ ok?: boolean }>;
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

/** The name and password WuOS keeps for us, or null (no WuOS, nothing kept, or an older app). */
export async function credentialsFromWuos(): Promise<{ username: string; password: string } | null> {
  const own = await wuos();
  if (!own) return null;
  try {
    const { username, password } = await own.plugin.credentials();
    return username && password ? { username, password } : null;
  } catch {
    return null;
  }
}

/** Gives WuOS the name and password the server just accepted (kept only if its setting is on). */
export async function rememberInWuos(username: string, password: string): Promise<void> {
  const own = await wuos();
  if (!own) return;
  try {
    await own.plugin.remember({ username, password });
  } catch {
    // no vault: nothing to do
  }
}
