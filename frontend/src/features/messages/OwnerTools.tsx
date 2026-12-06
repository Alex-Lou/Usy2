import { useEffect, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { MsgIcon } from "./icons";
import { setMuted } from "./quiet";
import { clearSandbox, writeEcho } from "./sandbox";

/*
 * ⋮ → Options: the guardian's own tools, on his account alone (nothing of it shows anywhere else,
 * nor for the other account): the sandbox, first on the page (QuickSandbox), and « Rien que pour
 * moi » (QuietTools: the sourdine; SandboxTools: the sandbox's Écho and « Vider »). Each acts at
 * once (no « Enregistrer »). His « Calmer le jeu » is with hers, in « Conversation » (CalmTools).
 */

const chip = (on: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (on ? "msg-count--on" : "");

/** What an action said (done, or to try again). */
function Said({ said }: { said: { text: string; ok: boolean } | null }) {
  if (!said) return null;
  return (
    <p role="status" className={"flex items-center gap-1 text-xs " + (said.ok ? "text-text-muted" : "text-danger")}>
      {said.ok && <Icon name="check" size={13} className="text-primary" />}
      {said.text}
    </p>
  );
}

/** First on the page: the sandbox, a touch away. */
export function QuickSandbox({ onOpen }: { onOpen: () => void }) {
  return (
    <section aria-labelledby="msg-quick" className="msg-quick flex items-center gap-3 rounded-[18px] p-3">
      <SandboxMark size={42} />
      <div className="min-w-0 flex-1">
        <h2 id="msg-quick" className="text-[15px] font-bold">Bac à sable</h2>
        <p className="text-[11.5px] text-text-muted">Une conversation avec personne, pour essayer.</p>
      </div>
      <button type="button" onClick={onOpen} className="msg-cta shrink-0 rounded-full px-4 py-2 text-[13px] font-extrabold press">
        Entrer
      </button>
    </section>
  );
}

/** The sourdine: no notification of hers any more, her calls still ring. */
export function QuietTools({ muted, partnerName }: { muted: boolean; partnerName: string }) {
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null);
  const mute = (on: boolean) => {
    if (on === muted) return;
    setSaid(null);
    setMuted(on)
      .then(() => setSaid({ ok: true, text: on ? `Sourdine : plus aucune notification de ${partnerName}. Ses appels sonnent toujours.` : `Sourdine levée : les notifications de ${partnerName} reviennent.` }))
      .catch(() => setSaid({ ok: false, text: "La sourdine n'a pas pu changer. Réessaie." }));
  };
  return (
    <>
      <p className="text-xs text-text-muted">
        Plus aucune notification de {partnerName} (messages, réactions, {"« je pense à toi »"}), sur tous tes appareils : tu vois tout en ouvrant MemoChat. Ses appels sonnent toujours.
      </p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Sourdine">
        {[{ on: false, label: "Désactivée" }, { on: true, label: "Activée" }].map((o) => (
          <button key={o.label} type="button" role="radio" aria-checked={muted === o.on} onClick={() => mute(o.on)} className={chip(muted === o.on)}>
            {o.label}
          </button>
        ))}
      </div>
      <Said said={said} />
    </>
  );
}

/** The sandbox: going in, its Écho, and emptying it. */
export function SandboxTools({ echo, onEcho, onOpenSandbox }: { echo: boolean; onEcho: (on: boolean) => void; onOpenSandbox: () => void }) {
  const [sure, setSure] = useState(false); // « Vider » asks once more
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!sure) return;
    const t = window.setTimeout(() => setSure(false), 4000);
    return () => window.clearTimeout(t);
  }, [sure]);
  const empty = () => {
    setSure(false);
    setSaid(null);
    clearSandbox()
      .then(() => setSaid({ ok: true, text: "Bac à sable vidé." }))
      .catch(() => setSaid({ ok: false, text: "Le bac à sable n'a pas pu être vidé. Réessaie." }));
  };
  return (
    <>
      <p className="text-xs text-text-muted">Une conversation avec personne, pour essayer : rien ne part, personne ne le voit.</p>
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
              onEcho(o.on);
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
      <Said said={said} />
    </>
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
