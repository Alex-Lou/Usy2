import { useEffect, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { calmQuestion, calmQuiet, calmTime, type CalmView } from "./calm";
import { Neon } from "../../components/ui/Neon";

export type CalmControls = { view: CalmView; start: (ask: boolean) => Promise<void>; reopen: () => Promise<void> };

/**
 * 🕊️ « Calmer le jeu », in ⋮ › Options › Conversation (its section has the title), for both. Either
 * one pauses the conversation (asking the other or not) and reopens it; while the other one's pause
 * is on, it only says so. {@code partner}: « elle » (Ilya's screen) or « il » (Anya's), for the words.
 */
export function CalmTools({ partnerName, myName, partner, calm }: {
  partnerName: string;
  /** My display name: the question is in my name. */
  myName: string;
  partner: "elle" | "il";
  calm: CalmControls;
}) {
  const [ask, setAsk] = useState(true);
  const [sure, setSure] = useState(false); // « Calmer le jeu » asks once more
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 5000);
    return () => window.clearTimeout(t);
  }, [sure]);

  const she = partner === "elle";
  const on = calm.view.phase !== "NONE";
  const mine = on && calm.view.mine;
  const run = (go: () => Promise<void>, ok: string) => {
    setSure(false);
    setSaid(null);
    go()
      .then(() => setSaid({ ok: true, text: ok }))
      .catch(() => setSaid({ ok: false, text: "Pas pris en compte. Réessaie." }));
  };
  const chip = (active: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (active ? "msg-count--on" : "");

  return (
    <div className="flex flex-col gap-2.5">
      <div>
        <p className="text-xs text-text-muted">
          Le temps de souffler : la conversation se met en pause des deux côtés (ni message, ni réaction, ni appel), et {partnerName} ne te voit plus écrire ni lire.{" "}
          {she ? "Elle le voit en ouvrant MemoChat, sans notification." : "Il le voit en ouvrant MemoChat, et une notification le prévient."} Tu rouvres quand tu veux.
        </p>
      </div>
      {mine ? (
        <>
          <p role="status" className="msg-calm-note rounded-2xl px-3.5 py-2.5 text-[13px]">
            {calm.view.phase === "ASKED" && <>En pause · {partnerName} a reçu la question.</>}
            {calm.view.phase === "WAITING" && <>En pause · {partnerName} préfère attendre : la question revient à {calmTime(calm.view.retryAt)}.</>}
            {calm.view.phase === "QUIET" && <>En pause, sans question · {partner} voit « {calmQuiet(myName)} »</>}
          </p>
          <button type="button" onClick={() => run(calm.reopen, "Conversation rouverte.")} className="msg-cta rounded-[14px] py-3 text-sm font-bold press">
            <Neon name="rouvrir" size={20} className="mr-1.5" />Rouvrir la conversation
          </button>
        </>
      ) : on ? (
        <p role="status" className="msg-calm-note rounded-2xl px-3.5 py-2.5 text-[13px]">
          {calm.view.phase === "ASKED" && <>En pause · {partnerName} a calmé le jeu : sa question t'attend dans la conversation.</>}
          {calm.view.phase === "WAITING" && <>En pause · {partnerName} a calmé le jeu : sa question revient à {calmTime(calm.view.retryAt)}.</>}
          {calm.view.phase === "QUIET" && <>En pause · {calmQuiet(partnerName)}</>}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={`Lui demander ${she ? "si elle veut" : "s'il veut"} parler calmement`}>
            <span className="mr-1 text-[13px] font-semibold">Lui demander {she ? "si elle veut" : "s'il veut"} parler calmement</span>
            {[{ on: true, label: "Oui" }, { on: false, label: "Non" }].map((o) => (
              <button key={o.label} type="button" role="radio" aria-checked={ask === o.on} onClick={() => setAsk(o.on)} className={chip(ask === o.on)}>
                {o.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-text-muted">{she ? "Ce qu'elle verra :" : "Ce qu'il verra :"}</span>
            <p className="msg-calm-card rounded-[18px] px-3.5 py-3 text-center text-[13.5px] font-semibold">
              {ask ? calmQuestion(myName) : calmQuiet(myName)}
              {ask && <span className="mt-1.5 block text-[12px] font-normal opacity-80">« Oui, d'accord » · « Non, je préfère attendre »</span>}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (sure
              ? run(() => calm.start(ask), !ask ? "Conversation en pause."
                : she ? "Envoyé : elle le verra en ouvrant MemoChat." : "Envoyé : il le voit dans MemoChat, et une notification le prévient.")
              : setSure(true))}
            className={"rounded-[14px] py-3 text-sm font-bold press " + (sure ? "msg-cta" : "msg-field")}
          >
            {sure ? `${she ? "Sûr" : "Sûre"} ? Toucher encore pour calmer le jeu` : <><Neon name="calme" size={20} className="mr-1.5" />Calmer le jeu</>}
          </button>
        </>
      )}
      {said && (
        <p role="status" className={"flex items-center gap-1 text-xs " + (said.ok ? "text-text-muted" : "text-danger")}>
          {said.ok && <Icon name="check" size={13} className="text-primary" />}
          {said.text}
        </p>
      )}
    </div>
  );
}
