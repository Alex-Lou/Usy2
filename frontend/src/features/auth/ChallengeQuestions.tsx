import { useMemo, useState, type FormEvent } from "react";
import { answerChallenge } from "./api";

/** Questions nobody can answer: they never open anything (the server always says no). */
const QUESTIONS = [
  "Combien de marches comptait l'escalier de ton école primaire ?",
  "Quel était le prénom du chat de ta grand-mère maternelle ?",
  "De quelle couleur était le cartable de ton voisin de classe en CE1 ?",
  "Combien de fenêtres avait la cuisine de ton enfance ?",
  "Quel temps faisait-il le jour où tu as eu ton permis ?",
  "Quel parfum de glace as-tu commandé en août 2009 ?",
  "Quel était le numéro de la place de parking de ton premier dentiste ?",
  "Combien de boutons avait le manteau que tu portais à 7 ans ?",
];
const TRIES = 3;

/**
 * The trap, on a device the account does not trust, after too many tries (server: login's
 * « challenge »): it looks like an unlocking check, every answer is written down in the security
 * journal, and none is ever right. A trusted device never sees it.
 */
export function ChallengeQuestions({ username, onBack }: { username: string; onBack: () => void }) {
  const questions = useMemo(() => [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, TRIES), []);
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const done = step >= TRIES;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || answer.trim() === "") return;
    setBusy(true);
    try {
      await answerChallenge(username, questions[step], answer);
    } catch {
      // always: incorrect
    }
    const next = step + 1;
    setError(next < TRIES ? `Réponse incorrecte. Il te reste ${TRIES - next} essai${TRIES - next > 1 ? "s" : ""}.` : null);
    setStep(next);
    setAnswer("");
    setBusy(false);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3" role="alert">
        <h2 className="text-xl font-bold">Vérification échouée</h2>
        <p className="text-sm text-text-muted">Le compte reste bloqué pour le moment. Réessaie plus tard.</p>
        <button type="button" onClick={onBack} className="self-start text-sm font-semibold text-primary press">
          Retour
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <h2 className="text-xl font-bold">Vérification de sécurité renforcée</h2>
      <p className="text-sm text-text-muted">Trop d'essais depuis cet appareil. Réponds à {TRIES} questions pour débloquer le compte.</p>
      <p className="rounded-token-sm border border-border bg-surface-2 p-3 text-sm">
        Question {step + 1} sur {TRIES} : {questions[step]}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <input
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        placeholder="Ta réponse"
        aria-label="Ta réponse"
        maxLength={200}
        autoComplete="off"
        className="h-11 rounded-token-sm border border-border bg-surface px-3 text-[15px] outline-none focus:border-primary"
      />
      <button type="submit" disabled={busy} className="btn-brand h-11 rounded-token-sm font-semibold press disabled:opacity-60">
        Valider
      </button>
    </form>
  );
}
