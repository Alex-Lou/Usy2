import { useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { CAST, type Who } from "./codes";
import { CybwujiFace } from "./Cybwuji";
import { saveCybwuji, useCybwuji, type CybwujiSettings } from "./settings";

const ROWS: { v: CybwujiSettings["row"]; label: string }[] = [
  { v: "last", label: "Comme la dernière fois" },
  { v: "open", label: "Toujours ouverte" },
  { v: "closed", label: "Fermée" },
];
const COLOURS: { v: CybwujiSettings["colours"]; label: string }[] = [
  { v: "theirs", label: "Les leurs" },
  { v: "theme", label: "Celles de mon thème" },
];

/** What each one is like as my companion, in the conversation (companion/). */
const TRAITS: Record<Who, string> = {
  miko: "vit en vrai chat : se promène, fait sa toilette, pétrit, grimpe sur les messages, chasse sa pelote, dort en boule",
  bulle: "sautille partout sur ses deux pattes, bavarde toute seule, lit sa lettre, grimpe lire les messages par-dessus",
  mochi: "est une vraie gelée : il se tortille, s'étale pour la sieste, dégouline du bord des messages, mange son haricot",
  pip: "file en traînant des étincelles, fait la roue sur ses pointes, joue avec sa comète, se dédouble en constellation",
  luna: "flotte en rêvant, son étoile et sa petite planète avec elle, se berce sur les messages",
  nuage: "dérive au vent, se cache derrière les messages pour jeter un œil, pleut quand il a le blues, jongle avec sa goutte",
};

/** What the closed section says. */
export function cybwujiSummary(s: CybwujiSettings): string {
  if (!s.enabled) return "Non";
  const row = `rangée ${s.row === "last" ? "comme la dernière fois" : s.row === "open" ? "toujours ouverte" : "fermée"}`;
  const pet = s.companion !== "none" ? CAST.find((c) => c.id === s.companion)?.name : null;
  return pet ? `Oui · ${pet} vit dans la conversation · ${row}` : `Oui · ${row}`;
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
            <h3 className="text-[13px] font-bold" id="cyb-pet">Ton compagnon</h3>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="cyb-pet">
              <button type="button" role="radio" aria-checked={s.companion === "none"} onClick={() => s.companion !== "none" && change({ companion: "none" })} className={chip(s.companion === "none")}>
                Aucun
              </button>
              {CAST.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={s.companion === c.id}
                  onClick={() => s.companion !== c.id && change({ companion: c.id })}
                  className={chip(s.companion === c.id) + " flex items-center gap-1 !py-0.5 !pl-1"}
                >
                  <CybwujiFace who={c.id} size={26} theme={s.colours === "theme"} />
                  {c.name}
                </button>
              ))}
            </div>
            <p className="text-xs text-text-muted">
              {s.companion === "none"
                ? "Un Cybwuji peut vivre dans ta conversation, derrière les messages : il a sa vie, son jouet, son caractère, court voir les messages qui arrivent, s'endort si on le laisse."
                : `${CAST.find((c) => c.id === s.companion)!.name} ${TRAITS[s.companion]}. Touche-le là où il n'y a pas de message, ou porte-le du doigt.`}
            </p>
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
