import { useEffect, useState } from "react";
import { MsgIcon } from "../messages/icons";
import { callSetup, openCallSetting, type CallSetting, type CallSetupState } from "./callBridge";

/** A brand's own « start in the background » page cannot be read: the person says it is done. */
const AUTOSTART_DONE = "memochat.calls.autostart";
/** « Plus tard »: the card comes back after this. */
const LATER = "memochat.calls.later";
const LATER_FOR_MS = 3 * 24 * 3600 * 1000;

/** The brands that stop apps in the background: their own setting, opened by « Régler ». */
const BRAND: Record<CallSetupState["brand"], string | null> = {
  xiaomi: "Autoriser le démarrage automatique",
  oppo: "Autoriser le démarrage automatique",
  samsung: "Mettre MemoChat « jamais en veille »",
  other: null,
};

interface Step {
  what: CallSetting;
  text: string;
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // a private window: asked again next time
  }
}

/** What is missing on this phone for calls to ring at once, in order. */
export function missingSteps(state: CallSetupState, autostartDone: boolean): Step[] {
  const steps: Step[] = [];
  if (!state.notifications) steps.push({ what: "notifications", text: "Autoriser les notifications de MemoChat" });
  else if (!state.callChannel) steps.push({ what: "callChannel", text: "Remettre la sonnerie des « Appels »" });
  if (!state.fullScreen) steps.push({ what: "fullScreen", text: "Afficher les appels en plein écran" });
  if (!state.battery) steps.push({ what: "battery", text: "Ne pas mettre MemoChat en veille" });
  const brand = BRAND[state.brand];
  if (brand && !autostartDone) steps.push({ what: "autostart", text: brand });
  return steps;
}

/**
 * 📞 A card under the header, only in MemoChat and only when this phone might not ring for a
 * call at once: what is missing (notifications, the call's ringtone, full screen, battery, and
 * the brands that stop apps in the background), each with « Régler », which opens the phone's
 * own page. Checked again each time the app comes back. « Plus tard »: hidden 3 days.
 */
export function CallSetupPrompt() {
  const [state, setState] = useState<CallSetupState | null>(null);
  const [autostartDone, setAutostartDone] = useState(() => read(AUTOSTART_DONE) === "1");
  const [later, setLater] = useState(() => Number(read(LATER)) > Date.now());

  useEffect(() => {
    const check = () => {
      if (document.visibilityState === "visible") void callSetup().then(setState);
    };
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);

  if (!state || later) return null;
  const steps = missingSteps(state, autostartDone);
  if (steps.length === 0) return null;

  const done = () => {
    write(AUTOSTART_DONE, "1");
    setAutostartDone(true);
  };
  const postpone = () => {
    write(LATER, String(Date.now() + LATER_FOR_MS));
    setLater(true);
  };

  return (
    <section role="status" aria-label="Réglages des appels" className="msg-sheet mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-3xl rounded-2xl px-4 py-3 text-[13px]">
      <div className="mb-2 flex items-center gap-2">
        <MsgIcon name="phone" size={16} className="shrink-0 text-primary" />
        <b className="min-w-0 flex-1">Pour que les appels sonnent toujours</b>
        <button type="button" onClick={postpone} className="shrink-0 rounded-full px-2 py-1 text-[12px] opacity-70 press">
          Plus tard
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {steps.map((step) => (
          <li key={step.what} className="flex items-center gap-3">
            <span className="min-w-0 flex-1">{step.text}</span>
            {step.what === "autostart" && (
              <button type="button" onClick={done} className="shrink-0 rounded-full px-2.5 py-1.5 text-[12px] opacity-80 press">
                C'est fait
              </button>
            )}
            <button type="button" onClick={() => void openCallSetting(step.what)} className="msg-cta shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold press">
              Régler
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
