import { useEffect, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { calmQuestion, calmQuiet, calmTime, type CalmView } from "./calm";
import { MsgIcon } from "./icons";
import { setMuted } from "./quiet";
import { clearSandbox, readEcho, writeEcho } from "./sandbox";

/**
 * ⋮ → Options → « Rien que pour moi »: the guardian's own tools, on his account alone (nothing of it
 * shows anywhere else, nor for the other account): the sourdine, the sandbox with its Écho and
 * « Vider », and « Calmer le jeu ». Each acts at once (no « Enregistrer »).
 */
export function OwnerTools({ muted, partnerName, myName, onOpenSandbox, calm }: {
  muted: boolean;
  partnerName: string;
  /** His display name: the question is in his name. */
  myName: string;
  onOpenSandbox: () => void;
  calm: { view: CalmView; start: (ask: boolean) => Promise<void>; reopen: () => Promise<void> };
}) {
  const [echo, setEcho] = useState(readEcho);
  const [sure, setSure] = useState(false); // « Vider » asks once more
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);

  const mute = (on: boolean) => {
    if (on === muted) return;
    setSaid(null);
    setMuted(on)
      .then(() => setSaid({ ok: true, text: on ? `Sourdine : plus aucune notification de ${partnerName}. Ses appels sonnent toujours.` : `Sourdine levée : les notifications de ${partnerName} reviennent.` }))
      .catch(() => setSaid({ ok: false, text: "La sourdine n'a pas pu changer. Réessaie." }));
  };
  const empty = () => {
    setSure(false);
    setSaid(null);
    clearSandbox()
      .then(() => setSaid({ ok: true, text: "Bac à sable vidé." }))
      .catch(() => setSaid({ ok: false, text: "Le bac à sable n'a pas pu être vidé. Réessaie." }));
  };

  const [ask, setAsk] = useState(true);
  const [calmSure, setCalmSure] = useState(false); // « Calmer le jeu » asks once more
  useEffect(() => {
    if (!calmSure) return;
    const t = window.setTimeout(() => setCalmSure(false), 5000);
    return () => window.clearTimeout(t);
  }, [calmSure]);
  const calmOn = calm.view.phase !== "NONE";
  const calmDo = (run: () => Promise<void>, ok: string) => {
    setCalmSure(false);
    setSaid(null);
    run()
      .then(() => setSaid({ ok: true, text: ok }))
      .catch(() => setSaid({ ok: false, text: "Pas pris en compte. Réessaie." }));
  };

  const chip = (on: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (on ? "msg-count--on" : "");
  return (
    <section aria-labelledby="msg-mine" className="mt-2 flex flex-col gap-4 border-t border-border pt-5">
      <div>
        <h2 id="msg-mine" className="text-[17px] font-bold">Rien que pour moi</h2>
        <p className="mt-0.5 text-xs text-text-muted">Sur ton compte seulement : {partnerName} ne voit rien de tout ça.</p>
      </div>

      <div className="flex flex-col gap-2.5">
        <div>
          <h3 id="msg-quiet" className="text-[15px] font-semibold">Sourdine</h3>
          <p className="mt-0.5 text-xs text-text-muted">
            Plus aucune notification de {partnerName} (messages, réactions, {"«\u00a0je pense à toi\u00a0»"}), sur tous tes appareils : tu vois tout en ouvrant MemoChat. Ses appels sonnent toujours.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="msg-quiet">
          {[{ on: false, label: "Désactivée" }, { on: true, label: "Activée" }].map((o) => (
            <button key={o.label} type="button" role="radio" aria-checked={muted === o.on} onClick={() => mute(o.on)} className={chip(muted === o.on)}>
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <div>
          <h3 id="msg-sandbox" className="text-[15px] font-semibold">Bac à sable</h3>
          <p className="mt-0.5 text-xs text-text-muted">Une conversation avec personne, pour essayer : rien ne part, personne ne le voit.</p>
        </div>
        <button type="button" onClick={onOpenSandbox} className="msg-field flex items-center gap-3 rounded-[14px] px-3 py-2.5 text-left press">
          <SandboxMark size={34} />
          <span className="min-w-0 flex-1 text-sm font-semibold">Ouvrir le bac à sable</span>
          <Icon name="chevronLeft" size={18} className="rotate-180 text-text-muted" />
        </button>
        <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Écho">
          <span className="mr-1 text-[13px]">
            <b className="font-semibold">Écho</b> <span className="text-text-muted">· mes messages reviennent, comme reçus</span>
          </span>
          {[{ on: false, label: "Désactivé" }, { on: true, label: "Activé" }].map((o) => (
            <button
              key={o.label}
              type="button"
              role="radio"
              aria-checked={echo === o.on}
              onClick={() => {
                setEcho(o.on);
                writeEcho(o.on);
              }}
              className={chip(echo === o.on)}
            >
              {o.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => (sure ? empty() : setSure(true))}
          className={"flex items-center gap-2 self-start rounded-full px-1 py-1 text-[13px] press " + (sure ? "text-danger" : "text-text-muted")}
        >
          <Icon name="trash" size={15} />
          {sure ? "Sûr ? Toucher encore pour tout effacer" : "Vider le bac à sable"}
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        <div>
          <h3 id="msg-calm" className="text-[15px] font-semibold">🕊️ Calmer le jeu</h3>
          <p className="mt-0.5 text-xs text-text-muted">
            Le temps de souffler : la conversation se met en pause des deux côtés (ni message, ni réaction, ni appel), et {partnerName} ne te voit plus écrire ni lire. Elle le voit en ouvrant MemoChat, sans notification. Tu rouvres quand tu veux.
          </p>
        </div>
        {calmOn ? (
          <>
            <p role="status" className="msg-calm-note rounded-2xl px-3.5 py-2.5 text-[13px]">
              {calm.view.phase === "ASKED" && <>En pause · {partnerName} a reçu la question.</>}
              {calm.view.phase === "WAITING" && <>En pause · {partnerName} préfère attendre : la question revient à {calmTime(calm.view.retryAt)}.</>}
              {calm.view.phase === "QUIET" && <>En pause, sans question · elle voit « {calmQuiet(myName)} »</>}
            </p>
            <button type="button" onClick={() => calmDo(calm.reopen, "Conversation rouverte.")} className="msg-cta rounded-[14px] py-3 text-sm font-bold press">
              💚 Rouvrir la conversation
            </button>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Lui demander si elle veut parler calmement">
              <span className="mr-1 text-[13px] font-semibold">Lui demander si elle veut parler calmement</span>
              {[{ on: true, label: "Oui" }, { on: false, label: "Non" }].map((o) => (
                <button key={o.label} type="button" role="radio" aria-checked={ask === o.on} onClick={() => setAsk(o.on)} className={chip(ask === o.on)}>
                  {o.label}
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-text-muted">Ce qu'elle verra :</span>
              <p className="msg-calm-card rounded-[18px] px-3.5 py-3 text-center text-[13.5px] font-semibold">
                {ask ? calmQuestion(myName) : calmQuiet(myName)}
                {ask && <span className="mt-1.5 block text-[12px] font-normal opacity-80">« Oui, d'accord » · « Non, je préfère attendre »</span>}
              </p>
            </div>
            <button
              type="button"
              onClick={() => (calmSure ? calmDo(() => calm.start(ask), ask ? "Envoyé : elle le verra en ouvrant MemoChat." : "Conversation en pause.") : setCalmSure(true))}
              className={"rounded-[14px] py-3 text-sm font-bold press " + (calmSure ? "msg-cta" : "msg-field")}
            >
              {calmSure ? "Sûr ? Toucher encore pour calmer le jeu" : "🕊️ Calmer le jeu"}
            </button>
          </>
        )}
      </div>

      {said && (
        <p role="status" className={"flex items-center gap-1 text-xs " + (said.ok ? "text-text-muted" : "text-danger")}>
          {said.ok && <Icon name="check" size={13} className="text-primary" />}
          {said.text}
        </p>
      )}
    </section>
  );
}

/** The sandbox's round mark: a pencil, where the other one's photo would be. */
export function SandboxMark({ size }: { size: number }) {
  return (
    <span className="msg-field grid shrink-0 place-items-center rounded-full text-primary" style={{ width: size, height: size }} aria-hidden="true">
      <MsgIcon name="edit" size={Math.round(size * 0.5)} />
    </span>
  );
}
