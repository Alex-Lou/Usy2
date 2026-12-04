import { useEffect, useState } from "react";
import { type PendingLogin, waitForApproval } from "./api";
import { useAuth } from "./useAuth";

/** How often the new device asks whether it was let in. */
const ASK_EVERY_MS = 3000;

/**
 * The new device, after the right password: the number to touch on a trusted device, a
 * countdown, and it opens by itself once approved (server: auth/Devices). Shared by MemoCat and
 * MemoChat's login screens.
 */
export function DeviceWait({ pending, onCancel }: { pending: PendingLogin; onCancel: () => void }) {
  const { completeLogin } = useAuth();
  const [left, setLeft] = useState(() => secondsLeft(pending.expiresAt));
  const [ended, setEnded] = useState<"refused" | "expired" | null>(null);

  useEffect(() => {
    const tick = window.setInterval(() => setLeft(secondsLeft(pending.expiresAt)), 1000);
    return () => window.clearInterval(tick);
  }, [pending.expiresAt]);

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
  if (pending.code === null) {
    // Her own device, stopped for a reason: he only has to say yes (nothing to show him). Never his own name.
    const refused = pending.reason?.startsWith("mot de passe refusé");
    const who = pending.approver ?? "Cybwu";
    return (
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="text-4xl" aria-hidden="true">🐾</span>
        <h2 className="mt-2 text-xl font-bold">{who} est prévenu</h2>
        <p className="text-sm text-text-muted">
          {refused
            ? "Ton mot de passe n'a pas été accepté."
            : "Ton mot de passe est bon, mais une protection t'a bloquée par erreur."}
        </p>
        <p className="text-sm text-text-muted">{who} peut te laisser entrer depuis son téléphone.</p>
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
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <h2 className="text-xl font-bold">Cet appareil est nouveau</h2>
      <p className="text-sm text-text-muted">
        {pending.approver
          ? `Pour entrer, ${pending.approver} doit le valider.`
          : "Pour entrer, valide-le depuis un de tes appareils de confiance."}
      </p>
      <p className="my-3 font-display text-6xl font-extrabold tracking-wider text-primary" aria-label={`Nombre ${pending.code}`}>
        {pending.code}
      </p>
      <p>
        {pending.approver ? (
          <>
            Sur son téléphone, {pending.approver} touche <b>{pending.code}</b>.
          </>
        ) : (
          <>
            Sur ton téléphone, ouvre MemoCat ou MemoChat et touche <b>{pending.code}</b>.
          </>
        )}
      </p>
      <p className="mt-2 flex items-center gap-2 text-sm text-text-muted" aria-live="polite">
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
