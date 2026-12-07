import { useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { CAST, type Who } from "./codes";
import { CybwujiFace } from "./Cybwuji";
import { saveCybwuji, useCybwuji, type CybwujiSettings } from "./settings";

/** What each one is like as my companion, in the conversation (companion/). Pip is the first. */
const TRAITS: Partial<Record<Who, string>> = {
  miko: "un vrai chat : se fait les griffes, mange une lettre, crache sa boule de poils, s'accroche aux messages, fait tomber ce qui dépasse",
  bulle: "sautille sur ses deux pattes, bavarde toute seule, lit sa lettre, grimpe lire les messages par-dessus",
  mochi: "une vraie gelée : se tortille, s'étale pour la sieste, dégouline du bord des messages, mange son haricot",
  pip: "file en traînant des étincelles, fait la roue sur ses pointes, joue avec sa comète, se dédouble en constellation",
  luna: "flotte en rêvant, son étoile et sa petite planète avec elle, se berce sur les messages",
  nuage: "dérive au vent, se cache derrière les messages pour jeter un œil, pleut quand il a le blues, jongle avec sa goutte",
};

/** Those that can be my companion: Pip alone now (the server keeps no other). */
const PETS = CAST.filter((c) => c.id === "pip");

/** The last one I had (this phone), to give it back when I turn the companion on again. */
const LAST = "memocat.cybCompanionLast";
const lastOne = (): Who => {
  try {
    const v = localStorage.getItem(LAST);
    return PETS.some((c) => c.id === v) ? (v as Who) : "pip";
  } catch {
    return "pip";
  }
};

/** What the closed section says. */
export function companionSummary(s: CybwujiSettings): string {
  if (s.companion === "none") return "Désactivé";
  const name = CAST.find((c) => c.id === s.companion)?.name ?? "";
  return s.enabled ? `Activé · ${name}` : `${name} · en pause (Cybwuji désactivés)`;
}

/**
 * Options › Expression › Compagnon: one Cybwuji that lives in my conversation, behind the messages
 * (companion/engine.ts), or none. On: which one. On my account (every device of mine), kept at once.
 */
export function CompanionOptions() {
  const s = useCybwuji();
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const on = s.companion !== "none";
  const change = (companion: CybwujiSettings["companion"]) => {
    setSaid(null);
    const keep = companion !== "none" ? companion : s.companion; // (turned off: the one I had, for next time)
    if (keep !== "none") {
      try {
        localStorage.setItem(LAST, keep);
      } catch {
        /* (private browsing: Pip next time) */
      }
    }
    saveCybwuji({ ...s, companion })
      .then(() => setSaid({ ok: true, text: "Sur tous tes appareils." }))
      .catch(() => setSaid({ ok: false, text: "Pas enregistré. Réessaie." }));
  };
  const chip = (active: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (active ? "msg-count--on" : "");
  return (
    <>
      <p className="text-xs text-text-muted">
        Un Cybwuji qui vit dans ta conversation, toujours derrière les messages : il a sa vie, son jouet, son caractère, court voir les messages qui arrivent et s'endort si on le laisse. Touche-le là où il n'y a pas de message, ou porte-le du doigt.
      </p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Compagnon">
        {[{ v: false, label: "Désactivé" }, { v: true, label: "Activé" }].map((o) => (
          <button key={o.label} type="button" role="radio" aria-checked={on === o.v} onClick={() => on !== o.v && change(o.v ? lastOne() : "none")} className={chip(on === o.v)}>
            {o.label}
          </button>
        ))}
      </div>
      {on && (
        <div className="flex flex-col gap-2">
          {PETS.length > 1 && (
          <>
          <h3 className="text-[13px] font-bold" id="cyb-pet">Lequel</h3>
          <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-labelledby="cyb-pet">
            {PETS.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={s.companion === c.id}
                onClick={() => s.companion !== c.id && change(c.id)}
                className={"msg-field msg-count flex flex-col items-center gap-0.5 rounded-[16px] py-1.5 text-[12.5px] font-semibold press " + (s.companion === c.id ? "msg-count--on" : "")}
              >
                <CybwujiFace who={c.id} size={40} live={s.companion === c.id} theme={s.colours === "theme"} />
                {c.name}
              </button>
            ))}
          </div>
          </>
          )}
          <p className="text-xs text-text-muted">
            {CAST.find((c) => c.id === s.companion)!.name} — {TRAITS[s.companion as Who]}.
          </p>
          <p className="text-xs text-text-muted">Lance-le fort vers le bord de l'écran : il part chez l'autre, y vit sa vie deux minutes puis revient (un repère au bord le rappelle). Seulement quand l'autre est dans la conversation.</p>
          {!s.enabled && <p className="text-xs text-text-muted">Les Cybwuji sont désactivés (section Cybwuji) : ton compagnon revient dès que tu les réactives.</p>}
        </div>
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
