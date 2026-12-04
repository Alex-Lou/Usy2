import { apiUrl, getToken } from "../../lib/api/client";

/** How the call goes on this phone, for its bar. */
export type NativeCallPhase = "outgoing" | "connecting" | "active" | "reconnecting";

/** What makes calls ring on this phone (see CallSetup). */
export interface CallSetupState {
  notifications: boolean;
  callChannel: boolean;
  fullScreen: boolean;
  battery: boolean;
  brand: "xiaomi" | "samsung" | "oppo" | "other";
}

export type CallSetting = "notifications" | "callChannel" | "fullScreen" | "battery" | "autostart";

/**
 * The MemoChat app's own calls (android/messenger: CallNotifier, Ringer, CallService,
 * CallBridgePlugin): the phone rings with « Répondre » / « Refuser », even closed, and with the
 * phone's ringtone while the conversation is on screen; a call going on is told to Android
 * (its bar with « Raccrocher », the microphone kept with another app on screen, earpiece or
 * loudspeaker). The screens tell it what they show, and give « Refuser » / « Raccrocher » what
 * they need to tell the server without the app.
 * In the other apps and on the website: nothing (null). In an older MemoChat, the newer calls
 * fail quietly (the screens then do as before).
 */
interface CallBridge {
  setSession(options: { api: string; token: string }): Promise<void>;
  clearSession(): Promise<void>;
  setConversationShown(options: { shown: boolean }): Promise<void>;
  stopRinging(): Promise<void>;
  callOver(): Promise<void>;
  ringHere(options: { callId: string; caller: string; video: boolean }): Promise<void>;
  stopRingHere(): Promise<void>;
  callState(options: { callId: string; partner: string; phase: NativeCallPhase; video: boolean; since?: number }): Promise<void>;
  setSpeaker(options: { on: boolean }): Promise<{ on: boolean }>;
  callSetup(): Promise<CallSetupState>;
  openCallSetting(options: { what: CallSetting }): Promise<void>;
  addListener(event: "hangUp", listener: (data: { callId: string }) => void): Promise<{ remove: () => Promise<void> }>;
}

let bridge: Promise<{ plugin: CallBridge } | null> | null = null;

/** Wrapped: a plugin cannot be a promise's value (it would be taken for a promise itself). */
function callBridge(): Promise<{ plugin: CallBridge } | null> {
  bridge ??= import("@capacitor/core")
    .then(({ Capacitor, registerPlugin }) => (Capacitor.isPluginAvailable("CallBridge") ? { plugin: registerPlugin<CallBridge>("CallBridge") } : null))
    .catch(() => null);
  return bridge;
}

const quietly = (task: (b: CallBridge) => Promise<void>) => () =>
  callBridge()
    .then((b) => b && task(b.plugin))
    .catch(() => {});

/** This app shows calls itself (told to the server when the phone registers). */
export const hasNativeCalls = async () => (await callBridge()) !== null;

/** At each start, signed in: the server's address and the sign-in, for « Refuser ». */
export const shareCallSession = () => {
  const token = getToken();
  return token ? quietly((b) => b.setSession({ api: apiUrl(""), token }))() : Promise.resolve();
};

export const forgetCallSession = quietly((b) => b.clearSession());
export const setConversationShown = (shown: boolean) => quietly((b) => b.setConversationShown({ shown }))();
export const stopNativeRinging = quietly((b) => b.stopRinging());
export const nativeCallOver = quietly((b) => b.callOver());

/** The phone's ringtone for a call on screen: true when the app rang it (else the screens play their own tone). */
export async function ringHere(callId: number, caller: string, video: boolean): Promise<boolean> {
  const b = await callBridge();
  if (!b) return false;
  try {
    await b.plugin.ringHere({ callId: String(callId), caller, video });
    return true;
  } catch {
    return false; // an older MemoChat
  }
}

export const stopRingHere = quietly((b) => b.stopRingHere());

/** The call on this phone, for Android (its bar, the microphone kept in the background). */
export const reportCallState = (callId: number, partner: string, phase: NativeCallPhase, video: boolean, since: number | null) =>
  quietly((b) => b.callState({ callId: String(callId), partner, phase, video, since: since ?? undefined }))();

/** « Haut-parleur »: whether it is on now; null where the app cannot switch it. */
export async function setSpeaker(on: boolean): Promise<boolean | null> {
  const b = await callBridge();
  if (!b) return null;
  try {
    return (await b.plugin.setSpeaker({ on })).on;
  } catch {
    return null;
  }
}

/** What makes calls ring on this phone; null outside MemoChat (or in an older one). */
export async function callSetup(): Promise<CallSetupState | null> {
  const b = await callBridge();
  if (!b) return null;
  try {
    return await b.plugin.callSetup();
  } catch {
    return null;
  }
}

export const openCallSetting = (what: CallSetting) => quietly((b) => b.openCallSetting({ what }))();

/** « Raccrocher » in the call's bar (Android's notifications): @return how to stop listening. */
export function onBarHangUp(listener: (callId: number) => void): () => void {
  let handle: { remove: () => Promise<void> } | null = null;
  let stopped = false;
  void callBridge().then(async (b) => {
    if (!b || stopped) return;
    try {
      handle = await b.plugin.addListener("hangUp", (data) => listener(Number(data.callId)));
      if (stopped) void handle.remove();
    } catch {
      // an older MemoChat: no bar
    }
  });
  return () => {
    stopped = true;
    void handle?.remove().catch(() => {});
  };
}
