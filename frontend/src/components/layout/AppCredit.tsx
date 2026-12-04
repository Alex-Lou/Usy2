import { useLiveUpdate } from "../../lib/appUpdate";

/**
 * Discreet, at the bottom of MemoCat's settings and of MemoChat's Infos: the version running (the
 * app's number and its screens' in the apps, the date of the build on the website) and who made it.
 * {@code withVersion}: false where the version is already shown (MemoChat's Infos).
 */
export function AppCredit({ app, withVersion = true }: { app: "MemoCat" | "MemoChat"; withVersion?: boolean }) {
  const live = useLiveUpdate();
  const built = new Date(__BUILD_DATE__).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const version = live.apk
    ? `${app} v${live.apk}${live.running ? ` · écrans ${live.running.slice(0, 7)}` : ""}`
    : `${app} · version du ${built}`;
  return (
    <p className="mt-4 text-center text-[11px] leading-relaxed text-text-muted">
      {withVersion && (
        <>
          {version}
          <br />
        </>
      )}
      par <span className="font-semibold">Cybwu</span>
    </p>
  );
}
