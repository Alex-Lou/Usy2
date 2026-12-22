import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../../components/ui/Icon";
import { ApiError } from "../../lib/api/client";
import { latestApk } from "../../lib/appUpdate";
import type { PendingLogin } from "../auth/api";
import { ChallengeQuestions } from "../auth/ChallengeQuestions";
import { DeviceWait } from "../auth/DeviceWait";
import { useAuth } from "../auth/useAuth";
import { MEMOCHAT_RELEASES_URL, offerAndroidApp } from "./androidApp";

/**
 * Signing in to Messages, in its own look: the MemoCat account, once. Signed
 * in, the conversation comes straight away (and MemoCat is signed in too).
 */
export function MessagesLogin() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [apk, setApk] = useState<string | null>(null); // MemoChat's newest APK, once our server (apps.DOMAIN) answered
  /** A device the account does not trust yet: the number to show while waiting for a yes. */
  const [pending, setPending] = useState<PendingLogin | null>(null);
  /** Too many tries from a device the account does not trust: the trap's questions. */
  const [challenge, setChallenge] = useState(false);
  useEffect(() => {
    if (offerAndroidApp) void latestApk("memochat").then(setApk);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const waiting = await login(username.trim(), password);
      if (waiting) {
        setPending(waiting);
        setPassword("");
      }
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
      setBusy(false);
    }
  }

  if (pending || challenge) {
    return (
      <div className="msg-app overflow-y-auto">
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-10">
          {pending ? (
            <DeviceWait pending={pending} onCancel={() => setPending(null)} />
          ) : (
            <ChallengeQuestions username={username.trim()} onBack={() => setChallenge(false)} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="msg-app overflow-y-auto">
      <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-3.5 px-6 py-10">
        <span className="msg-cta grid h-16 w-16 place-items-center rounded-[18px]" aria-hidden="true">
          <Icon name="chat" size={30} />
        </span>
        <h1 className="mt-1.5 text-[26px] font-bold tracking-tight">Messages</h1>
        <p className="text-text-muted">Notre conversation, à part. Ton compte MemoCat suffit.</p>
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Nom d'utilisateur"
          aria-label="Nom d'utilisateur"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className="msg-field h-12 rounded-xl px-3.5 text-[15px] outline-none placeholder:text-text-muted focus:border-primary"
        />
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Mot de passe"
          aria-label="Mot de passe"
          autoComplete="current-password"
          required
          className="msg-field h-12 rounded-xl px-3.5 text-[15px] outline-none placeholder:text-text-muted focus:border-primary"
        />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" disabled={busy} className="msg-cta mt-1 h-[50px] rounded-[14px] text-[15.5px] font-bold press disabled:opacity-60">
          {busy ? "Connexion…" : "Se connecter"}
        </button>
        <p className="text-center text-[12.5px] text-text-muted">À faire une seule fois : l'app reste connectée.</p>
        {offerAndroidApp && (
          <a href={apk ?? MEMOCHAT_RELEASES_URL} className="mt-2 flex items-center justify-center gap-2 text-sm font-semibold text-primary press">
            <Icon name="download" size={18} />
            Installer l'app MemoChat
          </a>
        )}
      </form>
    </div>
  );
}
