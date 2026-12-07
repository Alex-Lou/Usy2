import { useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { CAST } from "./codes";
import { CybwujiFace } from "./Cybwuji";
import { saveCybwuji, useCybwuji, type CybwujiSettings } from "./settings";
import { liteOn } from "../../../lib/lite";

const ROWS: { v: CybwujiSettings["row"]; label: string }[] = [
  { v: "last", label: "Comme la dernière fois" },
  { v: "open", label: "Toujours ouverte" },
  { v: "closed", label: "Fermée" },
];
const COLOURS: { v: CybwujiSettings["colours"]; label: string }[] = [
  { v: "theirs", label: "Les leurs" },
  { v: "theme", label: "Celles de mon thème" },
];


/** What the closed section says. */
export function cybwujiSummary(s: CybwujiSettings): string {
  if (!s.enabled) return "Non";
  return `Oui · rangée ${s.row === "last" ? "comme la dernière fois" : s.row === "open" ? "toujours ouverte" : "fermée"}`;
}

/**
 * Options › Personnalisation › Cybwuji: offered or not (reactions and stickers), their row under the emojis, their colours.
 * On my account (every device of mine); each choice kept at once, like the sourdine.
 */
export function CybwujiOptions({ partnerName }: { partnerName: string }) {
  const s = useCybwuji();
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const [turn, setTurn] = useState(0);
  const change = (next: Partial<CybwujiSettings>) => {
    setSaid(null);
    saveCybwuji({ ...s, ...next })
      .then(() => setSaid({ ok: true, text: "Sur tous tes appareils." }))
      .catch(() => setSaid({ ok: false, text: "Pas enregistré. Réessaie." }));
  };
  const chip = (on: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (on ? "msg-count--on" : "");
  return (
    <>
      <p className="text-xs text-text-muted">
        Nos petits personnages néon, pour réagir aux messages et en stickers : une flèche au bout des émojis les déroule, le « + » a les leurs, et la petite bulle à droite du champ de message envoie un sticker. Ceux que {partnerName} t'envoie restent toujours visibles.
      </p>
      <button type="button" onClick={() => setTurn((t) => (t + 1) % CAST.length)} aria-label="Les Cybwuji" className="msg-field flex justify-between rounded-[16px] px-2 py-1">
        {CAST.map((c, i) => (
          <CybwujiFace key={c.id} who={c.id} size={44} live={turn === i} theme={s.colours === "theme"} />
        ))}
      </button>
      <div className="flex flex-col gap-2">
        <h3 className="text-[13px] font-bold" id="cyb-on">Les Cybwuji</h3>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="cyb-on">
          {[{ on: true, label: "Oui" }, { on: false, label: "Non" }].map((o) => (
            <button key={o.label} type="button" role="radio" aria-checked={s.enabled === o.on} onClick={() => s.enabled !== o.on && change({ enabled: o.on })} className={chip(s.enabled === o.on)}>
              {o.label}
            </button>
          ))}
        </div>
        {!s.enabled && <p className="text-xs text-text-muted">Plus de Cybwuji dans tes réactions, ni dans le « + », ni en stickers.</p>}
        {s.enabled && liteOn() && <p className="text-xs text-text-muted">En pause sur ce téléphone tant que l'économie de batterie est activée (Options › Téléphone).</p>}
      </div>
      {s.enabled && (
        <>
          <div className="flex flex-col gap-2">
            <h3 className="text-[13px] font-bold" id="cyb-row">La rangée sous les émojis</h3>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="cyb-row">
              {ROWS.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={s.row === o.v} onClick={() => s.row !== o.v && change({ row: o.v })} className={chip(s.row === o.v)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <h3 className="text-[13px] font-bold" id="cyb-colours">Leurs couleurs</h3>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="cyb-colours">
              {COLOURS.map((o) => (
                <button key={o.v} type="button" role="radio" aria-checked={s.colours === o.v} onClick={() => s.colours !== o.v && change({ colours: o.v })} className={chip(s.colours === o.v)}>
                  {o.label}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
      {said && (
        <p role="status" className={"flex items-center gap-1 text-xs " + (said.ok ? "text-text-muted" : "text-danger")}>
          {said.ok && <Icon name="check" size={13} className="text-primary" />}
          {said.text}
        </p>
      )}
    </>
  );
}
