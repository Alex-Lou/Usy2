import { useEffect, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { CalmTools, type CalmControls } from "./CalmTools";
import { MsgIcon } from "./icons";
import { setMuted } from "./quiet";
import { clearSandbox, readEcho, writeEcho } from "./sandbox";

/**
 * ⋮ → Options → « Rien que pour moi »: the guardian's own tools, on his account alone (nothing of it
 * shows anywhere else, nor for the other account): the sourdine, the sandbox with its Écho and
 * « Vider », and his « Calmer le jeu » (CalmTools; Anya has hers among her options). Each acts at once
 * (no « Enregistrer »).
 */
export function OwnerTools({ muted, partnerName, myName, onOpenSandbox, calm }: {
  muted: boolean;
  partnerName: string;
  /** His display name: the question is in his name. */
  myName: string;
  onOpenSandbox: () => void;
  calm: CalmControls;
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

  const chip = (on: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (on ? "msg-count--on" : "");
  return (
    <section aria-labelledby="msg-mine" className="mt-2 flex flex-col gap-4 border-t border-border pt-5">
      <div>
        <h2 id="msg-mine" className="text-[17px] font-bold">Rien que pour moi</h2>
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

      <CalmTools partnerName={partnerName} myName={myName} partner="elle" calm={calm} />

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
