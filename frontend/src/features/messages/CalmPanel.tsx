import { useState } from "react";
import { SaveButton, useSaving } from "../../components/ui/SaveButton";
import { MsgIcon } from "./icons";
import { calmQuestion, calmQuiet, calmTime, type CalmView } from "./calm";
import { Neon } from "../../components/ui/Neon";

/**
 * 🕊️ In place of the message box while « Calmer le jeu » is on. The one asked (Anya or Ilya): the
 * question in a green card (« Oui, d'accord » walks the paws, then everything reopens; « Non » asks
 * « Es-tu certain·e ? »), the wait before it comes back, or « … a besoin d'un moment de calme. ». The one
 * who started it: where the other one is, and the box closed too (it reopens from ⋮ › Options).
 * Both: a locked field, nothing to write.
 */
export function CalmPanel({ view, mine, me, partnerName, onAnswer, onBusy }: {
  view: CalmView;
  /** The screen of the one who started it. */
  mine: boolean;
  /** Who reads it: « il » (Ilya) or « elle » (Anya), for « Es-tu certain·e ? ». */
  me: "il" | "elle";
  partnerName: string;
  onAnswer: (yes: boolean) => Promise<void>;
  /** While her answer goes (and its « ✓ » a moment after a yes), the panel stays though it is reopened. */
  onBusy: (busy: boolean) => void;
}) {
  const saving = useSaving();
  const sureWord = me === "elle" ? "Es-tu certaine ?" : "Es-tu certain ?";
  const [sure, setSure] = useState(false); // « Non » asks once more
  const [failed, setFailed] = useState(false);

  const answer = async (yes: boolean) => {
    setFailed(false);
    onBusy(true);
    const ok = await saving.run(() => onAnswer(yes));
    if (ok && yes) await new Promise((r) => window.setTimeout(r, 900)); // « ✓ C'est rouvert », then everything opens
    if (!ok) setFailed(true);
    setSure(false);
    onBusy(false);
  };

  const locked = (
    <div className="msg-field mx-1 flex h-11 items-center gap-2 rounded-[22px] px-4 text-[14px] text-text-muted" aria-disabled="true">
      <MsgIcon name="lock" size={15} />
      {mine ? "En pause · rouvre-la dans ⋮ › Options" : "Message"}
    </div>
  );

  if (mine) {
    const where = view.phase === "ASKED" ? `${partnerName} a reçu la question.`
      : view.phase === "WAITING" ? `${partnerName} préfère attendre : la question revient à ${calmTime(view.retryAt)}.`
      : `Sans question : ${partnerName} voit que tu as besoin d'un moment de calme.`;
    return (
      <div className="flex flex-col gap-2 px-2 pb-3 pt-2">
        <p role="status" className="msg-calm-note mx-auto rounded-2xl px-3.5 py-2 text-center text-[12.5px]">
          <b className="block text-[13px]"><Neon name="calme" size={18} className="mr-1" />Tu as calmé le jeu</b>
          {where}
        </p>
        {locked}
      </div>
    );
  }

  return (
    <div className="relative z-20 flex flex-col gap-2 px-2 pb-3 pt-2">
      {view.phase === "ASKED" && !sure && (
        <div role="dialog" aria-label="Parler calmement" className="msg-calm-card mx-1 flex flex-col gap-3 rounded-[22px] p-4 text-center animate-pop">
          <p className="text-[15px] font-semibold leading-snug">{calmQuestion(partnerName)}</p>
          <SaveButton
            state={saving.state}
            label="Oui, d'accord"
            done="C'est rouvert"
            onClick={() => void answer(true)}
            className="msg-cta rounded-[14px] py-3 text-[14.5px] font-bold press"
          />
          <button type="button" onClick={() => setSure(true)} disabled={saving.state === "saving"} className="msg-field rounded-[14px] py-2.5 text-[14px] font-semibold press disabled:opacity-50">
            Non, je préfère attendre
          </button>
          {failed && <p role="alert" className="text-xs text-danger">Pas envoyé. Réessaie.</p>}
        </div>
      )}
      {view.phase === "ASKED" && sure && (
        <div role="alertdialog" aria-label={sureWord} className="msg-sheet mx-1 flex flex-col gap-3 rounded-[22px] p-4 text-center animate-pop">
          <p className="text-[16px] font-bold">{sureWord}</p>
          <p className="text-[13px] text-text-muted">La question reviendra dans 15 minutes.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setSure(false)} className="msg-field flex-1 rounded-[14px] py-2.5 text-[14px] font-semibold press">Retour</button>
            <SaveButton
              state={saving.state}
              label="Oui, j'attends"
              done="D'accord"
              onClick={() => void answer(false)}
              className="msg-cta flex-1 rounded-[14px] py-2.5 text-[14px] font-bold press"
            />
          </div>
        </div>
      )}
      {view.phase === "WAITING" && (
        <p role="status" className="msg-calm-card mx-1 rounded-[22px] px-4 py-3 text-center text-[14px]">
          La question reviendra à {calmTime(view.retryAt)}.
        </p>
      )}
      {view.phase === "QUIET" && (
        <p role="status" className="msg-calm-card mx-1 rounded-[22px] px-4 py-3 text-center text-[14.5px] font-semibold">
          {calmQuiet(partnerName)}
        </p>
      )}
      {locked}
    </div>
  );
}
