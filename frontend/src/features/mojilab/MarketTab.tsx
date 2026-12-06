import { useState } from "react";
import { KaoShown } from "./KaoTab";
import type { Market, MarketItem } from "./market";
import { stickerThumb } from "./StickerView";

/**
 * (⇄) The common market: what each one deposited. « Prendre » copies it into my creations (once:
 * « Pris ✓ »); mine can be withdrawn from here (what was taken stays taken).
 */
export function MarketTab({ market, onTake, onWithdraw }: {
  market: Market;
  onTake: (m: MarketItem) => Promise<void>;
  onWithdraw: (m: MarketItem) => Promise<void>;
}) {
  const [busy, setBusy] = useState<number | null>(null);
  const act = async (m: MarketItem, what: (m: MarketItem) => Promise<void>) => {
    if (busy) return;
    setBusy(m.id);
    await what(m);
    setBusy(null);
  };
  return (
    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-4">
      <p className="px-4 pt-1 text-xs text-text-muted">Ce que chacun a déposé ici. « Prendre » le copie dans tes créations.</p>
      {market.state === "loading" && market.items.length === 0 && <p className="px-6 pt-10 text-center text-sm text-text-muted">Le marché arrive…</p>}
      {market.state === "failed" && (
        <div className="px-6 pt-10 text-center text-sm text-text-muted">
          <p>Le marché ne se charge pas.</p>
          <button type="button" onClick={market.reload} className="mojilab-btn mt-3 press">Réessayer</button>
        </div>
      )}
      {market.state === "ready" && market.items.length === 0 && (
        <p className="px-6 pt-10 text-center text-sm text-text-muted">Rien au marché pour l'instant. Dépose une création depuis sa fiche, dans Créations.</p>
      )}
      {market.items.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 px-4 pt-3">
          {market.items.map((m) => (
            <div key={m.id} className="mojilab-card mojilab-stall">
              {m.recipe.kind === "kao" ? <KaoShown r={m.recipe} className="mojilab-card-kao" /> : <img src={stickerThumb(m.recipe)} alt={`Sticker de ${m.mine ? "toi" : m.by}`} />}
              <small>{m.mine ? "déposé par toi" : `par ${m.by}`}</small>
              {m.mine ? (
                <button type="button" disabled={busy === m.id} onClick={() => void act(m, onWithdraw)} className="mojilab-take press">Retirer</button>
              ) : (
                <button type="button" disabled={m.taken || busy === m.id} onClick={() => void act(m, onTake)} className={"mojilab-take press " + (m.taken ? "mojilab-take--done" : "")}>
                  {m.taken ? "Pris ✓" : busy === m.id ? "…" : "Prendre"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {market.hasMore && (
        <div className="flex justify-center pt-3">
          <button type="button" onClick={market.more} className="mojilab-btn press">Voir plus</button>
        </div>
      )}
    </div>
  );
}
