import { phoneApp, type PhoneApp } from "../../lib/native";

/**
 * This device's secret once it is trusted (server: auth/Devices), sent at each login so the
 * password alone opens here. Kept across logouts: logging out does not make a device unknown.
 */
const DEVICE_KEY = "memocat.device";

export function deviceSecret(): string | null {
  try {
    return localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
}

export function rememberDevice(secret: string): void {
  try {
    localStorage.setItem(DEVICE_KEY, secret);
  } catch {
    // private window: the device will be asked about again next time
  }
}

const APP_NAMES: Record<PhoneApp, string> = { memochat: "MemoChat", memocat: "MemoCat", mojilab: "Mojilab" };

/** Which app this is, for the device's name on the server ("MemoChat · Android"); null in a browser. */
export async function appName(): Promise<string | null> {
  const app = await phoneApp().catch(() => null);
  return app && APP_NAMES[app];
}
