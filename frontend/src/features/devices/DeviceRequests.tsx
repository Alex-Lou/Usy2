import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../../components/ui/Icon";
import { ApiError } from "../../lib/api/client";
import { usePageVisible } from "../../hooks/usePageVisible";
import { ago } from "../couple/time";
import { approveRequest, DEVICES_CHANGED, fetchDevices, of, refuseRequest, type DeviceRequest } from "./api";

type Outcome = { tone: "ok" | "bad"; text: string; changePassword?: boolean };

/**
 * On the guardian's devices (he alone manages devices, for both accounts), full screen: « Anya veut
 * entrer » (or someone, on his own account), from a new device or stopped on her own (an address
 * banned by a robot, her account locked, her password refused twice). Always the same two buttons,
 * no number: « Laisser entrer », whenever he wants, or « Refuser » (its address banned for 7 days).
 * « Plus tard » puts the screen aside (to read the conversation first): a pill at the top brings it
 * back, and a new request shows at once. Looked for at start, when the app comes back, and live (the
 * server says when one comes). Mounted in both apps; nothing shows for the other account.
 */
export function DeviceRequests() {
  const [requests, setRequests] = useState<DeviceRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [later, setLater] = useState<number[]>([]); // the requests put aside with « Plus tard »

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
  const shown = requests.filter((r) => !later.includes(r.id));
  const request = shown[shown.length - 1];
  if (!request && !outcome) {
    const aside = requests[requests.length - 1];
    if (!aside) return null;
    return (
      <button
        type="button"
        onClick={() => setLater([])}
        style={{ top: "calc(env(safe-area-inset-top, 0px) + 10px)" }}
        className="entry-btn entry-yes fixed left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2 whitespace-nowrap !rounded-full px-4 py-2.5 text-sm font-semibold animate-pop"
      >
        <span className="entry-dot" aria-hidden="true" />
        {aside.mine ? "Quelqu'un" : aside.account} veut entrer · Décider
      </button>
    );
  }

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

  const approve = () =>
    decide(async () => {
      await approveRequest(request.id);
      return { tone: "ok", text: `${request.mine ? "Cet appareil entre" : `${request.account} entre`} maintenant.` };
    });

  const refuse = () =>
    decide(async () => {
      await refuseRequest(request.id);
      if (request.reason && request.passwordOk !== false) {
        return { tone: "bad", text: "Refusé. Son adresse est bloquée 7 jours." };
      }
      return request.mine
        ? { tone: "bad", text: "Refusé, adresse bloquée 7 jours. Si ce n'était pas toi, change ton mot de passe.", changePassword: true }
        : { tone: "bad", text: `Refusé, adresse bloquée 7 jours. Si ce n'était pas ${request.account}, changez le mot de passe ${of(request.account)}.` };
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
    <div className="entry-screen fixed inset-0 z-[90] flex justify-center" role="dialog" aria-modal="true" aria-labelledby="device-request-title">
      <div className="flex h-full w-full max-w-md flex-col overflow-y-auto px-5 pb-6 pt-10 animate-fade-up">
        {outcome ? (
          <div className="my-auto flex flex-col gap-4 text-center">
            {outcome.tone === "ok" && <Icon name="check" glass size={44} className="mx-auto text-[var(--color-success)]" />}
            <p className={outcome.tone === "ok" ? "text-lg font-semibold" : "text-lg font-semibold text-danger"} role="alert">
              {outcome.text}
            </p>
            {outcome.changePassword && (
              <Link to="/reglages?ouvrir=securite" onClick={() => setOutcome(null)} className="text-sm font-semibold text-primary press">
                Changer mon mot de passe
              </Link>
            )}
            <button type="button" onClick={() => setOutcome(null)} className={`entry-btn ${outcome.tone === "ok" ? "entry-yes" : "entry-soft"} h-12 font-semibold`}>
              OK
            </button>
          </div>
        ) : (
          <>
            <p className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-widest text-primary">
              <Icon name="lock" glass size={14} />
              Entrée
            </p>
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
                <Icon name={refusedPassword ? "x" : "check"} size={17} className={refusedPassword ? "text-danger" : "text-[var(--color-success)]"} />
                <span className="font-semibold">{refusedPassword ? "Son mot de passe n'a pas été accepté" : "Son mot de passe est bon"}</span>
              </li>
              <li className="flex items-center gap-3 border-t border-border py-2.5">
                <Icon name={/memochat|memocat|wuos|android|ios/i.test(request.label) ? "phone" : "laptop"} glass size={17} className="text-primary" />
                <span className="min-w-0 flex-1 truncate">{request.label}</span>
                <span className="text-xs text-text-muted">{request.newDevice ? "nouveau" : "son appareil"}</span>
              </li>
              {(request.location || request.ip) && (
                <li className="flex items-center gap-3 border-t border-border py-2.5">
                  <Icon name="place" glass size={17} className="text-primary" />
                  <span className="min-w-0 flex-1 truncate">{request.location ?? "Lieu inconnu"}</span>
                  <span className="text-xs text-text-muted">{request.ip}</span>
                </li>
              )}
              <li className="flex items-center gap-3 border-t border-border py-2.5">
                <Icon name="clock" size={17} className="text-primary" />
                <span className="flex-1">{ago(request.createdAt)}</span>
                <Countdown until={request.expiresAt} />
              </li>
            </ul>
            {request.check != null && (
              <div className="card mt-3 flex items-center gap-4 px-4 py-3">
                <span className="font-display text-4xl font-extrabold tracking-wider text-primary" aria-label={`Nombre ${request.check}`}>
                  {request.check}
                </span>
                <span className="text-xs text-text-muted">
                  Trompée plusieurs fois : son écran affiche ce nombre. Demande-le-lui si tu veux vérifier. Ton oui marche de toute façon.
                </span>
              </div>
            )}
            <div className="min-h-6 flex-1" />
            {/* Glass yes (green), glass no (coral): always, in both apps (entry.css). */}
            <button type="button" disabled={busy} onClick={approve} className="entry-btn entry-yes h-16 text-xl font-extrabold disabled:opacity-60">
              Oui, laisser entrer
            </button>
            <button type="button" disabled={busy} onClick={refuse} className="entry-btn entry-no mt-3 h-14 text-lg font-bold disabled:opacity-60">
              Non, refuser
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setLater((ids) => [...ids, request.id])}
              className="entry-btn entry-soft mx-auto mt-3 h-10 px-6 text-sm font-semibold disabled:opacity-60"
            >
              Plus tard
            </button>
            <p className="mt-1 text-center text-xs text-text-muted">
              {request.reason ? "Laisser entrer lève aussi le blocage de son adresse. " : ""}Refuser bloque cette adresse 7 jours.
            </p>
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
  const visible = usePageVisible();
  useEffect(() => {
    if (!visible) return; // out of sight: no ticks
    setNow(Date.now());
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(tick);
  }, [visible]);
  const left = Math.max(0, Math.round((new Date(until).getTime() - now) / 1000));
  return (
    <span className="text-xs text-text-muted">
      {left > 0 ? `expire dans ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : "expirée"}
    </span>
  );
}
