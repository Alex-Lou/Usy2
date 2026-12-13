import { useEffect, useState } from "react";
import { ApiError } from "../../lib/api/client";
import { ago } from "../couple/time";
import { blockAccount, fetchAccounts, unblockAccount, type Account } from "../accounts/api";

/**
 * « Comptes », for account n°1 alone (anyone else: the server answers « not found », nothing shows):
 * the other accounts, each blockable. Blocking logs it out everywhere at once (MemoCat and MemoChat)
 * and refuses its logins; « Débloquer » opens it again. Blocked for good: never undone. Nothing of
 * its data is deleted.
 */
export function AccountsSetting() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetchAccounts()
      .then((list) => alive && setAccounts(list))
      .catch((err) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 404) setHidden(true);
        else setError("Liste indisponible pour l'instant.");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function act(account: Account, change: () => Promise<Account[]>) {
    setBusy(account.id);
    setError(null);
    try {
      setAccounts(await change());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Impossible pour l'instant. Réessaie.");
    } finally {
      setBusy(null);
    }
  }

  function block(a: Account) {
    if (!window.confirm(`Bloquer ${a.displayName} ? Ses appareils sont déconnectés tout de suite, de MemoCat et de MemoChat. Rien n'est supprimé, et tu pourras le débloquer.`)) return;
    void act(a, () => blockAccount(a.id, false));
  }

  function blockForGood(a: Account) {
    const typed = window.prompt(
      `Bloquer ${a.displayName} définitivement ? Ce ne pourra plus être annulé depuis l'app. Rien n'est supprimé.\n\nPour confirmer, tape : ${a.displayName}`,
    );
    if (typed === null) return;
    if (typed.trim().toLowerCase() !== a.displayName.trim().toLowerCase()) {
      setError("Nom différent : rien n'a été bloqué.");
      return;
    }
    void act(a, () => blockAccount(a.id, true));
  }

  function unblock(a: Account) {
    if (!window.confirm(`Débloquer ${a.displayName} ? Ce compte pourra se reconnecter avec son mot de passe.`)) return;
    void act(a, () => unblockAccount(a.id));
  }

  if (hidden) return null;

  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Comptes">
      <p className="text-xs text-text-muted">
        Bloquer un compte le déconnecte partout, tout de suite, et l'empêche de se reconnecter. Ses messages, photos et
        souvenirs restent : rien n'est supprimé.
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {!accounts && !error && <p className="text-sm text-text-muted">Chargement…</p>}
      {accounts && accounts.length === 0 && <p className="text-sm text-text-muted">Aucun autre compte.</p>}
      {accounts && accounts.length > 0 && (
        <ul className="flex flex-col">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 border-t border-border py-3 first:border-t-0">
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">
                  {a.displayName}
                  <span className="ml-1.5 text-xs font-normal text-text-muted">@{a.username}</span>
                </span>
                <span className={`text-xs ${a.blockedAt ? "text-danger" : "text-text-muted"}`}>
                  {!a.blockedAt && "Actif"}
                  {a.blockedAt && (a.blockedForGood ? "Bloqué définitivement" : "Bloqué")}
                  {a.blockedAt && ` · ${ago(a.blockedAt)}`}
                </span>
              </span>
              {!a.blockedForGood && (
                <span className="flex flex-wrap gap-2">
                  {a.blockedAt ? (
                    <button
                      type="button"
                      disabled={busy === a.id}
                      onClick={() => unblock(a)}
                      className="rounded-token-sm border border-border px-2.5 py-1.5 text-xs font-semibold press hover:border-primary/60 disabled:opacity-60"
                    >
                      Débloquer
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy === a.id}
                      onClick={() => block(a)}
                      className="rounded-token-sm border border-border px-2.5 py-1.5 text-xs font-semibold press hover:border-danger/60 disabled:opacity-60"
                    >
                      Bloquer
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy === a.id}
                    onClick={() => blockForGood(a)}
                    className="rounded-token-sm border border-danger px-2.5 py-1.5 text-xs font-semibold text-danger press disabled:opacity-60"
                  >
                    Bloquer définitivement
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
