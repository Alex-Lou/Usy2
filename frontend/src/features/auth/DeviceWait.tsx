import { useEffect, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { usePageVisible } from "../../hooks/usePageVisible";
import { type PendingLogin, waitForApproval } from "./api";
import { useAuth } from "./useAuth";

/** How often the new device asks whether it was let in. */
const ASK_EVERY_MS = 3000;

/**
 * The device waiting for a yes, after the right password: who is told, a countdown, and it opens by
 * itself once let in (server: auth/Devices; no number any more). Shared by MemoCat and MemoChat's
 * login screens.
 */
export function DeviceWait({ pending, onCancel }: { pending: PendingLogin; onCancel: () => void }) {
  const { completeLogin } = useAuth();
  const [left, setLeft] = useState(() => secondsLeft(pending.expiresAt));
  const [ended, setEnded] = useState<"refused" | "expired" | null>(null);

  const visible = usePageVisible();

  useEffect(() => {
    if (!visible) return; // out of sight: no countdown
    setLeft(secondsLeft(pending.expiresAt));
    const tick = window.setInterval(() => setLeft(secondsLeft(pending.expiresAt)), 1000);
    return () => window.clearInterval(tick);
  }, [pending.expiresAt, visible]);

  useEffect(() => {
    let stopped = false;
    let timer = 0;
    const ask = async () => {
      try {
        const answer = await waitForApproval(pending.secret);
        if (stopped) return;
        if (answer.status === "approved" && answer.login) {
          completeLogin(answer.login, pending.secret);
          return;
        }
        if (answer.status === "refused" || answer.status === "expired") {
          setEnded(answer.status);
          return;
        }
      } catch {
        // offline for a moment: ask again
      }
      if (!stopped) timer = window.setTimeout(ask, ASK_EVERY_MS);
    };
    timer = window.setTimeout(ask, ASK_EVERY_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [pending.secret, completeLogin]);

  if (ended) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="alert">
        <h2 className="text-xl font-bold">{ended === "refused" ? "Demande refusée" : "Demande expirée"}</h2>
        <p className="text-sm text-text-muted">
          {ended === "refused"
            ? "Cette connexion a été refusée."
            : "Personne ne l'a validée à temps. Tu peux recommencer."}
        </p>
        <button type="button" onClick={onCancel} className="mt-2 font-semibold text-primary press">
          Recommencer
        </button>
      </div>
    );
  }

  const expired = left <= 0;
  // No number any more: he only has to say yes. Never his own name (whoever asks may not be Anya).
  const refused = pending.reason?.startsWith("mot de passe refusé");
  const who = pending.approver;
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <Icon name="paw" glass size={40} className="text-primary" />
      <h2 className="mt-2 text-xl font-bold">{who ? `${who} est prévenu` : "En attente de ton accord"}</h2>
      <p className="text-sm text-text-muted">
        {!pending.reason
          ? "Cet appareil est nouveau."
          : refused
            ? "Ton mot de passe n'a pas été accepté."
            : "Ton mot de passe est bon, mais une protection t'a bloquée par erreur."}
      </p>
      <p className="text-sm text-text-muted">
        {who
          ? `${who} peut te laisser entrer depuis son téléphone.`
          : "Sur ton téléphone, ouvre MemoCat ou MemoChat et touche « Laisser entrer »."}
      </p>
      {pending.code !== null && (
        <>
          <p className="mt-3 font-display text-5xl font-extrabold tracking-wider text-primary" aria-label={`Nombre ${pending.code}`}>
            {pending.code}
          </p>
          <p className="text-xs text-text-muted">
            {who ? `Donne ce nombre à ${who} (par message ou au téléphone) : il voit que c'est bien toi.` : "Le même nombre s'affiche sur ton téléphone."}
          </p>
        </>
      )}
      <span
        className="my-5 inline-block h-12 w-12 animate-spin rounded-full border-4 border-primary/25 border-t-primary"
        aria-hidden="true"
      />
      <p className="flex items-center gap-2 text-sm text-text-muted" aria-live="polite">
        <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-primary" aria-hidden="true" />
        {expired ? "Expirée…" : `En attente… expire dans ${minutesSeconds(left)}`}
      </p>
      <button type="button" onClick={onCancel} className="mt-4 text-sm font-semibold text-text-muted press">
        Annuler
      </button>
    </div>
  );
}

function secondsLeft(iso: string): number {
  return Math.max(0, Math.round((new Date(iso).getTime() - Date.now()) / 1000));
}

function minutesSeconds(s: number): string {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
