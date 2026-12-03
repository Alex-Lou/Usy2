import { apiUrl, getToken } from "../../lib/api/client";

/**
 * The MemoChat app's own incoming calls (android/messenger: CallNotifier, CallBridgePlugin): the
 * phone rings with « Répondre » / « Refuser », even closed. The screens tell it whether the
 * conversation is shown (it then rings here instead), stop its ringing once the call is on screen,
 * and give « Refuser » what it needs to tell the server without opening the app.
 * In the other apps and on the website: nothing (null).
 */
interface CallBridge {
  setSession(options: { api: string; token: string }): Promise<void>;
  clearSession(): Promise<void>;
  setConversationShown(options: { shown: boolean }): Promise<void>;
  stopRinging(): Promise<void>;
  callOver(): Promise<void>;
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
