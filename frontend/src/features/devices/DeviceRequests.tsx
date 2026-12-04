import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../lib/api/client";
import { ago } from "../couple/time";
import { approveRequest, DEVICES_CHANGED, fetchDevices, of, refuseRequest, type DeviceRequest } from "./api";

type Outcome = { tone: "ok" | "bad"; text: string; changePassword?: boolean };

/**
 * On the guardian's devices (he alone manages devices, for both accounts), full screen: « Anya veut
 * entrer » (or someone, on his own account). A new device: the right number among three lets it in,
 * a wrong one refuses it, « Ce n'est pas elle » refuses it and bans its address. Anya stopped on her
 * own device (an address banned by a robot, her account locked, her password refused twice): only
 * « Laisser entrer » or « Refuser ». Looked for at start, when the app comes back, and live (the
 * server says when one comes). Mounted in both apps; nothing shows for the other account.
 */
export function DeviceRequests() {
  const [requests, setRequests] = useState<DeviceRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const reload = useCallback(() => {
    fetchDevices()
      .then((v) => setRequests(v.requests))
      .catch(() => {
        /* offline: looked for again when the app comes back */
      });
  }, []);

  useEffect(() => {
    reload();
    const onVisible = () => document.visibilityState === "visible" && reload();
    window.addEventListener(DEVICES_CHANGED, reload);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(DEVICES_CHANGED, reload);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [reload]);

  // The newest first: the one just asked for (the server lists them oldest first).
  const request = requests[requests.length - 1];
  if (!request && !outcome) return null;

  async function decide(action: () => Promise<Outcome>) {
    if (busy) return;
    setBusy(true);
    try {
      setOutcome(await action());
    } catch (err) {
      setOutcome({ tone: "bad", text: err instanceof ApiError ? err.message : "Impossible pour l'instant. Réessaie." });
    } finally {
      setBusy(false);
      reload();
    }
  }

  const needsCode = request ? request.needsCode !== false : true;

  const approve = (code: number | null) =>
    decide(async () => {
      const { result } = await approveRequest(request.id, code);
      if (result !== "approved") return { tone: "bad", text: "Mauvais nombre : la demande est refusée." };
      return request.reason
        ? { tone: "ok", text: `✅ ${request.mine ? "Tu entres" : `${request.account} entre`} maintenant.` }
        : { tone: "ok", text: "✅ Appareil validé : il entre." };
    });

  const refuse = () =>
    decide(async () => {
      await refuseRequest(request.id);
      if (request.reason && request.passwordOk !== false) {
        return { tone: "bad", text: "Refusé. Son adresse est bloquée 7 jours." };
      }
      return request.mine
        ? { tone: "bad", text: "Bloqué. Quelqu'un connaît ton mot de passe : change-le.", changePassword: true }
        : { tone: "bad", text: `Bloqué. Quelqu'un connaît le mot de passe ${of(request.account)} : changez-le.` };
    });

  const who = request?.mine ? "Quelqu'un" : request?.account ?? "";
  const refusedPassword = request?.passwordOk === false;
  const title = !request ? "" : refusedPassword ? `${who} n'arrive pas à entrer` : `${who} veut entrer`;
  const why = !request
    ? ""
    : request.reason
      ? refusedPassword
        ? `Depuis son téléphone : ${request.reason}`
        : `Bloquée à l'entrée : ${request.reason}`
      : "Depuis un nouvel appareil";

  return (
    <div className="fixed inset-0 z-[90] flex justify-center bg-bg" role="dialog" aria-modal="true" aria-labelledby="device-request-title">
      <div className="flex h-full w-full max-w-md flex-col overflow-y-auto px-5 pb-6 pt-10 animate-fade-up">
        {outcome ? (
          <div className="my-auto flex flex-col gap-4 text-center">
            <p className={outcome.tone === "ok" ? "text-lg font-semibold" : "text-lg font-semibold text-danger"} role="alert">
              {outcome.text}
            </p>
            {outcome.changePassword && (
              <Link to="/reglages?ouvrir=securite" onClick={() => setOutcome(null)} className="text-sm font-semibold text-primary press">
                Changer mon mot de passe
              </Link>
            )}
            <button type="button" onClick={() => setOutcome(null)} className="btn-brand h-12 rounded-token-sm font-semibold press">
              OK
            </button>
          </div>
        ) : (
          <>
            <p className="text-center text-xs font-bold uppercase tracking-widest text-primary">🔐 Entrée</p>
            <div
              className="mx-auto mt-10 grid h-24 w-24 place-items-center rounded-full bg-surface-2 font-display text-4xl font-bold ring-2 ring-primary/50 ring-offset-8 ring-offset-bg"
              aria-hidden="true"
            >
              {request.mine ? "?" : request.account.slice(0, 1).toUpperCase()}
            </div>
            <h2 id="device-request-title" className="mt-8 text-center text-2xl font-bold">
              {title}
            </h2>
            <p className={`mt-1 text-center text-sm font-semibold ${request.reason ? "text-accent" : "text-primary"}`}>{why}</p>
            <ul className="card mt-5 flex flex-col px-4 text-sm">
              <li className="flex items-center gap-3 py-2.5">
                <span aria-hidden="true">{refusedPassword ? "❌" : "✅"}</span>
                <span className="font-semibold">{refusedPassword ? "Son mot de passe n'a pas été accepté" : "Son mot de passe est bon"}</span>
              </li>
              <li className="flex items-center gap-3 border-t border-border py-2.5">
                <span aria-hidden="true">{/memochat|memocat|wuos|android|ios/i.test(request.label) ? "📱" : "💻"}</span>
                <span className="min-w-0 flex-1 truncate">{request.label}</span>
                <span className="text-xs text-text-muted">{needsCode ? "nouveau" : "son appareil"}</span>
              </li>
              {(request.location || request.ip) && (
                <li className="flex items-center gap-3 border-t border-border py-2.5">
                  <span aria-hidden="true">📍</span>
                  <span className="min-w-0 flex-1 truncate">{request.location ?? "Lieu inconnu"}</span>
                  <span className="text-xs text-text-muted">{request.ip}</span>
                </li>
              )}
              <li className="flex items-center gap-3 border-t border-border py-2.5">
                <span aria-hidden="true">🕒</span>
                <span className="flex-1">{ago(request.createdAt)}</span>
                <Countdown until={request.expiresAt} />
              </li>
            </ul>
            <div className="min-h-6 flex-1" />
            {needsCode ? (
              <>
                <p className="mb-3 text-center text-sm text-text-muted">
                  Touche le nombre affiché sur {request.mine ? "le" : "son"} nouvel appareil :
                </p>
                <div className="grid grid-cols-3 gap-2.5">
                  {request.choices.map((n) => (
                    <button
                      key={n}
                      type="button"
                      disabled={busy}
                      onClick={() => approve(n)}
                      className="h-16 rounded-token-sm border border-border bg-surface-2 text-3xl font-extrabold press hover:border-primary disabled:opacity-60"
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={refuse}
                  className="mt-3 h-12 rounded-token-sm border border-danger/40 bg-danger/10 font-semibold text-danger press disabled:opacity-60"
                >
                  Ce n'est pas {request.mine ? "moi" : request.account} : bloquer
                </button>
                <p className="mt-2 text-center text-xs text-text-muted">Un mauvais nombre refuse la demande.</p>
              </>
            ) : (
              <>
                <button type="button" disabled={busy} onClick={() => approve(null)} className="btn-brand h-14 rounded-token-sm text-lg font-bold shadow-glow press disabled:opacity-60">
                  Laisser entrer
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={refuse}
                  className="mt-3 h-12 rounded-token-sm border border-danger/40 bg-danger/10 font-semibold text-danger press disabled:opacity-60"
                >
                  Refuser
                </button>
                <p className="mt-2 text-center text-xs text-text-muted">
                  Laisser entrer lève aussi le blocage de son adresse. Refuser bloque cette adresse 7 jours.
                </p>
              </>
            )}
            {requests.length > 1 && (
              <p className="mt-1 text-center text-xs text-text-muted">
                Encore {requests.length - 1} autre{requests.length > 2 ? "s" : ""} en attente ensuite.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** « expire dans 9:52 », ticking. */
function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, []);
  const left = Math.max(0, Math.round((new Date(until).getTime() - now) / 1000));
  return (
    <span className="text-xs text-text-muted">
      {left > 0 ? `expire dans ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "expirée"}
    </span>
  );
}
