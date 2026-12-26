import { useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { clearDiag, onDiag, readDiag, type DiagEntry } from "../../lib/diag";

/** Account n°1 alone: the server answers Réglages › Comptes to it alone (anyone else: « not found »). */
export function useIsFirstAccount(): boolean {
  const [first, setFirst] = useState(false);
  useEffect(() => {
    let alive = true;
    apiRequest<unknown>("/api/accounts")
      .then(() => alive && setFirst(true))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return first;
}

interface Health {
  startedAt: string;
  upSeconds: number;
  startsLast24h: number;
  lastStarts: string[];
  heapUsedMb: number;
  heapMaxMb: number;
  otherMb: number;
}

const since = (s: number) => (s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`);
const hhmm = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** The server: since when it runs, its starts in 24 h (deployments, or restarts after a crash), its memory. */
function ServerHealthLine() {
  const [h, setH] = useState<Health | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    apiRequest<Health>("/api/security/health").then(setH).catch(() => setFailed(true));
  }, []);
  if (failed) return <p className="text-xs text-text-muted">Serveur : état indisponible.</p>;
  if (!h) return null;
  return (
    <div className="rounded-token border border-border px-3 py-2 text-xs">
      <p>
        <b>Serveur</b> : en marche depuis {since(h.upSeconds)} · <b>{h.startsLast24h}</b> démarrage{h.startsLast24h > 1 ? "s" : ""} en 24 h
        {h.lastStarts.length > 0 && <span className="text-text-muted"> ({h.lastStarts.map(hhmm).join(", ")})</span>}
      </p>
      <p className="text-text-muted">
        Mémoire Java {h.heapUsedMb} / {h.heapMaxMb} Mo · reste {h.otherMb} Mo
      </p>
    </div>
  );
}

const time = (at: number) => new Date(at).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const secs = (ms: number) => `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`;

/**
 * ⏱ Réglages › Lenteurs (account n°1 alone): what was slow on this phone (lib/diag.ts), kept on it, the
 * newest first: a reading over 1.5 s or failed, a freeze of the screen over 0.2 s. A screenshot of it
 * says where it lags.
 */
export function DiagSetting() {
  const [list, setList] = useState<DiagEntry[]>(readDiag);
  useEffect(() => onDiag(() => setList(readDiag())), []);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-text-muted">
        Ce qui a été lent sur ce téléphone (rien n'est envoyé) : les demandes au serveur de plus de 1,5 s ou sans réponse, et les écrans figés plus de 0,2 s. Quand ça rame, fais une capture de cette liste.
      </p>
      <ServerHealthLine />
      {list.length === 0 ? (
        <p className="rounded-token border border-border px-3 py-2 text-sm text-text-muted">Rien de lent noté pour l'instant.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-token border border-border text-xs">
          {list.map((e, i) => (
            <li key={`${e.at}-${i}`} className="flex items-center gap-2 px-3 py-1.5">
              <span className="w-24 shrink-0 tabular-nums text-text-muted">{time(e.at)}</span>
              <span className="min-w-0 flex-1 truncate">{e.kind === "freeze" ? `Écran figé · ${e.what}` : e.what}</span>
              <span className="shrink-0 tabular-nums font-semibold">{secs(e.ms)}</span>
              {e.result && <span className={"shrink-0 " + (/^(coupée|sans réponse|contenu)/.test(e.result) || parseInt(e.result, 10) >= 500 ? "text-danger" : "text-text-muted")}>{e.result}</span>}
            </li>
          ))}
        </ul>
      )}
      {list.length > 0 && (
        <button type="button" onClick={clearDiag} className="self-start text-sm font-semibold text-primary press">
          Effacer la liste
        </button>
      )}
    </div>
  );
}
