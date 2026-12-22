import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { Input } from "../../components/ui/Input";
import { ApiError } from "../../lib/api/client";
import { credentialsFromWuos } from "../../lib/wuos";
import type { PendingLogin } from "./api";
import { ChallengeQuestions } from "./ChallengeQuestions";
import { DeviceWait } from "./DeviceWait";
import { useAuth } from "./useAuth";

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from;
  // Only a path of this app (never another site).
  const target = from && from.startsWith("/") && !from.startsWith("//") ? from : "/";
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** A device the account does not trust yet: the number to show while waiting for a yes. */
  const [pending, setPending] = useState<PendingLogin | null>(null);
  /** Too many tries from a device the account does not trust: the trap's questions. */
  const [challenge, setChallenge] = useState(false);
  /** Filled in from WuOS's vault (a phone with WuOS, « Retenir mon mot de passe MemoCat » on). */
  const [fromWuos, setFromWuos] = useState(false);
  const typed = useRef(false);

  // WuOS keeps the name and password: filled in (never over what is typed), never sent alone.
  useEffect(() => {
    let cancelled = false;
    void credentialsFromWuos().then((kept) => {
      if (cancelled || !kept || typed.current) return;
      setUsername(kept.username);
      setPassword(kept.password);
      setFromWuos(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // In, whichever way: the password on a trusted device, or the yes from one (DeviceWait).
  useEffect(() => {
    if (user) navigate(target, { replace: true });
  }, [user, navigate, target]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const waiting = await login(username, password);
      if (waiting) {
        setPending(waiting);
        setPassword("");
      }
      // Logged in: the effect above goes on.
    } catch (err) {
      if (err instanceof ApiError && err.status === 429 && err.data?.challenge === "questions") {
        setChallenge(true);
        return;
      }
      setError(
        err instanceof ApiError && err.status === 401
          ? "Identifiant ou mot de passe incorrect."
          : err instanceof ApiError && err.status === 429
            ? "Trop d'essais : réessaie plus tard."
            : err instanceof ApiError && err.data?.code === "auth.accountBlocked"
              ? err.message // « Ce compte est bloqué. » (Réglages › Comptes)
              : "Connexion impossible. Réessaie plus tard.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <div className="w-full max-w-sm animate-fade-up">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <span className="grid h-16 w-16 place-items-center rounded-token btn-brand animate-pop">
            <Icon name="heart" size={30} />
          </span>
          <h1 className="font-display text-4xl font-bold text-grad">MemoCat</h1>
          <p className="text-text-muted">Notre petit coin, rien qu'à nous deux 💫</p>
        </div>

        {pending ? (
          <div className="card p-6 shadow-glow">
            <DeviceWait pending={pending} onCancel={() => setPending(null)} />
          </div>
        ) : challenge ? (
          <div className="card p-6 shadow-glow">
            <ChallengeQuestions username={username} onBack={() => setChallenge(false)} />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="card p-6 shadow-glow">
          <label className="mb-1.5 block text-sm font-medium text-text-muted" htmlFor="username">
            Identifiant
          </label>
          <Input
            id="username"
            value={username}
            onChange={(e) => {
              typed.current = true;
              setUsername(e.target.value);
            }}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            className="mb-4"
          />

          <label className="mb-1.5 block text-sm font-medium text-text-muted" htmlFor="password">
            Mot de passe
          </label>
          <Input
            id="password"
            type="password"
            value={password}
            onChange={(e) => {
              typed.current = true;
              setPassword(e.target.value);
            }}
            autoComplete="current-password"
            required
            className={fromWuos ? "mb-2" : "mb-5"}
          />
          {fromWuos && <p className="mb-4 flex items-center gap-1 text-xs text-text-muted"><Icon name="key" size={13} className="text-primary" /> Rempli par WuOS</p>}

          {error && (
            <p role="alert" className="mb-4 rounded-token-sm border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? "Connexion…" : "Entrer"}
          </Button>
        </form>
        )}

      </div>
    </div>
  );
}
