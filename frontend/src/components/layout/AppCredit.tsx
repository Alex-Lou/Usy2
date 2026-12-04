import { useLiveUpdate } from "../../lib/appUpdate";

/**
 * Discreet, at the bottom of MemoCat's settings and of MemoChat's Options and Infos: the version
 * running (in the apps, their number and their screens'), when these screens were published, and
 * who made them. {@code withVersion}: false where the version is already shown (MemoChat's Infos).
 */
export function AppCredit({ app, withVersion = true }: { app: "MemoCat" | "MemoChat"; withVersion?: boolean }) {
  const live = useLiveUpdate();
  const published = new Date(__BUILD_DATE__).toLocaleString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const version = live.apk ? `${app} v${live.apk}${live.running ? ` · écrans ${live.running.slice(0, 7)}` : ""}` : app;
  return (
    <p className="mt-4 text-center text-[11px] leading-relaxed text-text-muted">
      {withVersion && (
        <>
          {version}
          <br />
        </>
      )}
      publiée le {published}
      <br />
      par <span className="font-semibold">Cybwu</span>
    </p>
  );
}
