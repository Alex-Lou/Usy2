import { useState, type FormEvent } from "react";
import { Button } from "../../components/ui/Button";
import { SaveButton, useSaving } from "../../components/ui/SaveButton";
import { Input } from "../../components/ui/Input";
import { ApiError, apiRequest } from "../../lib/api/client";
import { rememberInWuos } from "../../lib/wuos";
import { useAuth } from "../auth/useAuth";
import { Icon } from "../../components/ui/Icon";

/** As the server checks them (AuthService.changePassword): bcrypt reads no further than 72 bytes. */
const MIN_LENGTH = 12;
const MAX_BYTES = 72;

/**
 * "Pour moi": change my password, the current one first. Then every device of this account is
 * logged out, this one included (as the "Zone rouge"): back in with the new one.
 * A wrong current one counts as a failed login on the server (5 in a row: 15 minutes locked).
 */
export function PasswordSetting() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const saving = useSaving();
  const busy = saving.state === "saving" || saving.state === "done";
  const [error, setError] = useState<string | null>(null);

  const length = [...next].length;
  const tooLong = new TextEncoder().encode(next).length > MAX_BYTES;
  const mismatch = confirm !== "" && confirm !== next;
  const valid = current !== "" && length >= MIN_LENGTH && !tooLong && confirm === next;

  function close() {
    setOpen(false);
    setCurrent("");
    setNext("");
    setConfirm("");
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setError(null);
    const ok = await saving.run(async () => {
      try {
        await apiRequest("/api/auth/password", { method: "PUT", body: { currentPassword: current, newPassword: next } });
        if (user) await rememberInWuos(user.username, next); // WuOS keeps the new one, if it kept the old
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Impossible pour l'instant. Réessaie.");
        throw err;
      }
    });
    if (ok) window.setTimeout(logout, 900); // its ✓ seen, then back to the login, with the new one
  }

  return (
    <section className="card flex flex-col gap-3 p-4" aria-label="Mon mot de passe">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Icon name="key" glass size={18} className="text-primary" /> Mon mot de passe</h2>
        <p className="text-xs text-text-muted">
          Au moins {MIN_LENGTH} caractères. Le plus sûr : 4 ou 5 mots au hasard, comme « cornichon-lavande-phare-trottinette »
          (pas celui-là 😉). Ensuite, tous tes appareils sont déconnectés, celui-ci compris : reconnecte-toi avec le nouveau.
        </p>
      </div>
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-3">
          {/* For password managers: whose password this is. */}
          <input type="text" name="username" autoComplete="username" value={user?.username ?? ""} readOnly hidden />
          <label className="flex flex-col gap-1 text-sm font-medium text-text-muted">
            Mot de passe actuel
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-text-muted">
            Nouveau mot de passe
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
            {next !== "" && length < MIN_LENGTH && (
              <span className="text-xs font-normal">Encore {MIN_LENGTH - length} caractère{MIN_LENGTH - length > 1 ? "s" : ""}.</span>
            )}
            {tooLong && <span className="text-xs font-normal text-danger">Trop long.</span>}
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium text-text-muted">
            Le nouveau, encore une fois
            <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            {mismatch && <span className="text-xs font-normal text-danger">Les deux ne sont pas pareils.</span>}
          </label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <SaveButton
              type="submit"
              state={saving.state}
              disabled={!valid}
              label="Changer"
              done="Changé"
              className="btn-brand press rounded-token px-4 py-2.5 font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button type="button" onClick={close} disabled={busy} className="chip press text-sm">
              Annuler
            </button>
          </div>
        </form>
      ) : (
        <Button type="button" onClick={() => setOpen(true)} className="self-start">
          Changer mon mot de passe
        </Button>
      )}
    </section>
  );
}
