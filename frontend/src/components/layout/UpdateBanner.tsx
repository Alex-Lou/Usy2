import { useEffect, useState } from "react";
import { installApk, restartOnNewScreens, useApkUpdate, useLiveUpdate } from "../../lib/appUpdate";
import { Icon } from "../ui/Icon";

const CHECK_EVERY_MS = 10 * 60_000;

/** The app's main script, as the page loaded it: its name changes with every deployment. */
function currentScript(): string | null {
  return document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute("src") ?? null;
}

async function latestScript(): Promise<string | null> {
  const html = await fetch("/", { cache: "no-store" }).then((r) => (r.ok ? r.text() : ""));
  return html.match(/<script[^>]+type="module"[^>]+src="([^"]*\/assets\/[^"]+)"/)?.[1] ?? null;
}

/**
 * True once a newer deployment is online than the one this page runs.
 * Checked on return to the app and every few minutes (production only).
 */
export function useNewVersion(): boolean {
  const [fresh, setFresh] = useState(false);

  useEffect(() => {
    const mine = currentScript();
    if (!import.meta.env.PROD || !mine) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      latestScript()
        .then((latest) => latest && latest !== mine && setFresh(true))
        .catch(() => {
          /* offline: try again later */
        });
    };
    // Out of sight: no clock (checked again at the return).
    let timer = 0;
    const watch = () => {
      window.clearInterval(timer);
      timer = document.visibilityState === "visible" ? window.setInterval(check, CHECK_EVERY_MS) : 0;
    };
    const onVisibility = () => {
      watch();
      check();
    };
    watch();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);
  return fresh;
}

/**
 * After a deployment, a phone that kept the app open still runs the old one:
 * « Nouvelle version » appears, one tap reloads. In the MemoCat app (Android): new screens
 * downloaded (one tap restarts on them), or, rarely, a new app to install.
 */
export function UpdateBanner() {
  const fresh = useNewVersion();
  const live = useLiveUpdate();
  const apk = useApkUpdate();
  const pill = "flex items-center gap-2 rounded-full btn-brand px-4 py-2.5 text-sm font-semibold shadow-glow animate-pop press";
  let action: JSX.Element | null = null;
  if (apk) {
    action = (
      <button type="button" onClick={() => void installApk(apk)} className={pill}>
        <Icon name="sparkles" glass size={16} /> Nouvelle version de l'appli · {apk.downloaded ? "Mettre à jour" : "Installer"}
      </button>
    );
  } else if (live.status === "ready") {
    action = <button type="button" onClick={() => void restartOnNewScreens()} className={pill}><Icon name="sparkles" glass size={16} /> Nouvelle version · Redémarrer</button>;
  } else if (fresh) {
    action = <button type="button" onClick={() => window.location.reload()} className={pill}><Icon name="sparkles" glass size={16} /> Nouvelle version de MemoCat · Actualiser</button>;
  }
  if (!action) return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(var(--tabbar-h)+0.75rem)] z-[55] flex justify-center px-4 lg:bottom-4" role="status">
      {action}
    </div>
  );
}
