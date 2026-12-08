import { useEffect, useState } from "react";
import { apiRequest } from "../../lib/api/client";
import { clearDiag, onDiag, readDiag, type DiagEntry } from "../../lib/diag";

/** Account n°1 alone (the server says so with the companion's right, cybwuji settings). */
export function useIsFirstAccount(): boolean {
  const [first, setFirst] = useState(false);
  useEffect(() => {
    let alive = true;
    apiRequest<{ companionAllowed?: boolean }>("/api/me/cybwuji")
      .then((s) => alive && setFirst(!!s.companionAllowed))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return first;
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
      {list.length === 0 ? (
        <p className="rounded-token border border-border px-3 py-2 text-sm text-text-muted">Rien de lent noté pour l'instant.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-token border border-border text-xs">
          {list.map((e, i) => (
            <li key={`${e.at}-${i}`} className="flex items-center gap-2 px-3 py-1.5">
              <span className="w-24 shrink-0 tabular-nums text-text-muted">{time(e.at)}</span>
              <span className="min-w-0 flex-1 truncate">{e.kind === "freeze" ? `Écran figé · ${e.what}` : e.what}</span>
              <span className="shrink-0 tabular-nums font-semibold">{secs(e.ms)}</span>
              {e.result && <span className={"shrink-0 " + (e.result === "coupée" || Number(e.result) >= 500 ? "text-danger" : "text-text-muted")}>{e.result}</span>}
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
