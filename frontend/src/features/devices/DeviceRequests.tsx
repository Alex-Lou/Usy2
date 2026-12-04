import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../../lib/api/client";
import { ago } from "../couple/time";
import { approveRequest, DEVICES_CHANGED, fetchDevices, of, refuseRequest, type DeviceRequest } from "./api";

type Outcome = { tone: "ok" | "bad"; text: string; changePassword?: boolean };

/**
 * On the guardian's devices (he alone manages devices, for both accounts): « Quelqu'un veut entrer
 * sur ton compte » (or Anya's). The right number among three lets the new device in; a wrong one
 * refuses it; « Ce n'est pas moi » refuses it and bans its address. Looked for at start, when the
 * app comes back, and live (the server says when one comes). Mounted in both apps; nothing shows
 * for the other account (the server gives it no requests).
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

  const approve = (code: number) =>
    decide(async () => {
      const { result } = await approveRequest(request.id, code);
      return result === "approved"
        ? { tone: "ok", text: "✅ Appareil validé : il entre." }
        : { tone: "bad", text: "Mauvais nombre : la demande est refusée." };
    });

  const refuse = () =>
    decide(async () => {
      await refuseRequest(request.id);
      return request.mine
        ? { tone: "bad", text: "Bloqué. Quelqu'un connaît ton mot de passe : change-le.", changePassword: true }
        : { tone: "bad", text: `Bloqué. Quelqu'un connaît le mot de passe ${of(request.account)} : changez-le.` };
    });

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-4 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="device-request-title">
      <div className="card mc-opaque w-full max-w-sm p-5 shadow-glow animate-fade-up">
        {outcome ? (
          <div className="flex flex-col gap-3">
            <p className={outcome.tone === "ok" ? "font-semibold" : "font-semibold text-danger"} role="alert">
              {outcome.text}
            </p>
            {outcome.changePassword && (
              <Link to="/reglages?ouvrir=securite" onClick={() => setOutcome(null)} className="text-sm font-semibold text-primary press">
                Changer mon mot de passe
              </Link>
            )}
            <button type="button" onClick={() => setOutcome(null)} className="btn-brand h-11 rounded-token-sm font-semibold press">
              OK
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <h2 id="device-request-title" className="text-lg font-bold">
              {request.mine ? "Quelqu'un veut entrer sur ton compte" : `Quelqu'un veut entrer sur le compte ${of(request.account)}`}
            </h2>
            <div className="flex items-center gap-3 rounded-token-sm border border-border bg-surface-2 p-3">
              <span className="text-2xl" aria-hidden="true">{/memochat|memocat|wuos|android|ios/i.test(request.label) ? "📱" : "💻"}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{request.label}</p>
                <p className="text-xs text-text-muted">
                  {request.ip ? `Adresse ${request.ip} · ` : ""}
                  {ago(request.createdAt)}
                </p>
              </div>
            </div>
            <p className="text-sm text-text-muted">
              {request.mine ? "Si c'est toi" : `Si c'est ${request.account}`}, touche le nombre affiché sur{" "}
              {request.mine ? "le" : "son"} nouvel appareil :
            </p>
            <div className="grid grid-cols-3 gap-2">
              {request.choices.map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={busy}
                  onClick={() => approve(n)}
                  className="h-14 rounded-token-sm border border-border bg-surface-2 text-2xl font-extrabold press hover:border-primary disabled:opacity-60"
                >
                  {n}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={refuse}
              className="h-11 rounded-token-sm border border-danger/40 bg-danger/10 font-semibold text-danger press disabled:opacity-60"
            >
              Ce n'est pas {request.mine ? "moi" : request.account} : bloquer
            </button>
            <p className="text-xs text-text-muted">
              Un mauvais nombre refuse la demande.
              {requests.length > 1 && ` Encore ${requests.length - 1} autre${requests.length > 2 ? "s" : ""} en attente ensuite.`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
