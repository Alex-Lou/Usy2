import { useState } from "react";
import { liteChoice, liteOn, setLite, weakPhone, type LiteChoice } from "../../lib/lite";

const CHOICES: { v: LiteChoice; label: string }[] = [
  { v: "auto", label: "Automatique" },
  { v: "on", label: "Activée" },
  { v: "off", label: "Désactivée" },
];

/** What it says in the closed section. */
export function batterySummary(): string {
  const c = liteChoice();
  return c === "auto" ? `Automatique · ${liteOn() ? "activée sur ce téléphone" : "désactivée sur ce téléphone"}` : c === "on" ? "Activée" : "Désactivée";
}

/**
 * Options › Téléphone › Économie de batterie (lib/lite.ts), on this phone only: automatic (on for a
 * modest phone), always, or never. The page changes at once; the scene and the companion at their
 * next start.
 */
export function BatteryOptions() {
  const [choice, setChoice] = useState(liteChoice);
  const chip = (active: boolean) => "msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (active ? "msg-count--on" : "");
  return (
    <>
      <p className="text-xs text-text-muted">
        Moins de travail pour le téléphone, sans rien enlever : les animations en boucle jouent une fois puis se reposent, pas de flou derrière les panneaux, pas de reflets qui suivent l'inclinaison, la scène vivante en image fixe, le compagnon plus calme. Sur ce téléphone seulement.
      </p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Économie de batterie">
        {CHOICES.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={choice === o.v}
            onClick={() => {
              setLite(o.v);
              setChoice(o.v);
            }}
            className={chip(choice === o.v)}
          >
            {o.label}
          </button>
        ))}
      </div>
      {choice === "auto" && (
        <p className="text-xs text-text-muted">
          {weakPhone() ? "Ce téléphone est modeste : l'économie est activée." : "Ce téléphone est assez puissant : l'économie s'active seulement quand la batterie descend sous 20 %."}
        </p>
      )}
    </>
  );
}
