import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

let light: boolean | null = null; // MemoChat light, dark, or not on screen
let call = false; // the call screen (always dark) over it
let shown: SystemBarsStyle | undefined;

/**
 * The phone's status bar (the time, the battery) readable on MemoChat: dark icons on its light,
 * light icons on its dark and on the call screen; null: as the phone's own mode again (leaving
 * MemoChat). Only in the app.
 */
export function setBarsLight(on: boolean | null): void {
  light = on;
  sync();
}

/** The call screen is shown (or gone again). */
export function setCallShown(on: boolean): void {
  call = on;
  sync();
}

function sync(): void {
  const style = call ? SystemBarsStyle.Dark : light === null ? SystemBarsStyle.Default : light ? SystemBarsStyle.Light : SystemBarsStyle.Dark;
  if (style === shown || !Capacitor.isNativePlatform()) return;
  shown = style;
  SystemBars.setStyle({ style }).catch(() => {}); // an older app without it: as before
}
