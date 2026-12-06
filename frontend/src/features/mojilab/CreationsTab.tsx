import { useState } from "react";
import { KaoShown } from "./KaoTab";
import type { Mine } from "./store";
import { stickerThumb } from "./StickerView";

type Filter = "all" | "kao" | "sticker";
const FILTERS: [Filter, string][] = [["all", "Tout"], ["kao", "Kaomoji"], ["sticker", "Stickers"]];

/**
 * (⚗) « Mes créations »: mine only (private to my account, on all my phones). A tile opens its sheet
 * (export, change it, remove it). One not sent to the server yet shows a small cloud.
 */
export function CreationsTab({ list, onOpen }: { list: Mine[]; onOpen: (m: Mine) => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = list.filter((m) => filter === "all" || m.recipe.kind === filter);
  return (
    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-4">
      <p className="px-4 pt-1 text-xs text-text-muted">Privé : visible seulement sur ton compte, tant que tu ne l'envoies pas ou ne le déposes pas au marché.</p>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-2.5">
        {FILTERS.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={"mojilab-chip press " + (filter === id ? "mojilab-chip--on" : "")}>{name}</button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="px-6 pt-10 text-center text-sm text-text-muted">Rien ici pour l'instant. Crée ton premier dans Kaomoji ou Dessin ✎</p>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 px-4 pt-3">
          {shown.map((m) => (
            <button key={m.id} type="button" onClick={() => onOpen(m)} className="mojilab-card press" aria-label={m.recipe.kind === "kao" ? `Kaomoji ${m.recipe.text}` : "Sticker"}>
              {m.recipe.kind === "kao" ? (
                <KaoShown r={m.recipe} className="mojilab-card-kao" />
              ) : (
                <img src={stickerThumb(m.recipe)} alt="" />
              )}
              {m.pending && <span className="mojilab-cloud" title={m.refused ? "Refusée par le serveur" : "Pas encore envoyée au serveur"}>{m.refused ? "!" : "☁"}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
