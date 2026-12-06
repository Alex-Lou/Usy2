import type { CSSProperties } from "react";
import { Kao } from "../messages/KaomojiDrawer";
import { buildKao, HUES2, LIVES2, PIECES, type Look as KaoLook } from "../messages/kaomoji";
import { lifeOf } from "../messages/kaomojiAnatomy";
import { EXITS, exitOf, isExit } from "../messages/kaomojiExits";
import { LOOKS, type KaoRecipe, type Look } from "./render/recipe";

export const LOOK_NAMES: Record<Look, string> = { neon: "Néon", gummy: "Gelée", chrome: "Chrome", holo: "Holo", chalk: "Craie", plain: "Simple" };

export const blankKao = (): KaoRecipe => {
  const sel = [0, 1, 0, 0, 0, 1, 0];
  return { v: 1, kind: "kao", text: buildKao(sel), sel, hue: 155, life: "auto", exit: null, look: "neon" };
};

/** A kaomoji of mine, alive (MemoChat's own: each part its way), in its look. */
export function KaoShown({ r, className = "" }: { r: KaoRecipe; className?: string }) {
  const look: KaoLook = { hue: r.hue, body: r.life, mood: null, exit: r.exit, rainbow: false };
  return (
    <span className={`mojilab-look mojilab-look--${r.look} ${className}`} style={{ "--h": r.hue } as CSSProperties}>
      <Kao key={`${r.text}-${r.life}`} k={r.text} look={look} />
    </span>
  );
}

/**
 * (⚗) The kaomoji workshop: MemoChat's pieces (kaomoji.ts), the way it lives, its way out of the
 * screen, its colour; and, new, its look (neon, jelly, chrome, holo, chalk). Kept with « Garder ».
 */
export function KaoTab({ recipe, onChange, onKeep, busy }: { recipe: KaoRecipe; onChange: (r: KaoRecipe) => void; onKeep: () => void; busy: boolean }) {
  const sel = recipe.sel ?? [0, 0, 0, 0, 0, 0, 0];
  const set = (patch: Partial<KaoRecipe>) => onChange({ ...recipe, ...patch });
  const pick = (i: number, j: number) => {
    const next = sel.map((x, k) => (k === i ? j : x));
    set({ sel: next, text: buildKao(next) });
  };
  const surprise = () => {
    const next = PIECES.map((p, i) => ((i === 6 || i === 2) && Math.random() < 0.5 ? 0 : Math.floor(Math.random() * p.opts.length)));
    const ways = Object.keys(EXITS);
    onChange({
      ...recipe, sel: next, text: buildKao(next),
      hue: HUES2[Math.floor(Math.random() * HUES2.length)],
      life: LIVES2[1 + Math.floor(Math.random() * (LIVES2.length - 1))][1],
      exit: ways[Math.floor(Math.random() * ways.length)],
      look: LOOKS[Math.floor(Math.random() * LOOKS.length)],
    });
  };
  const lifeNow = lifeOf(recipe.text, recipe.life);
  const lifeName = (l: string) => LIVES2.find(([, v]) => v === l)?.[0] ?? l;
  const exitNow = recipe.exit === "none" ? null : recipe.exit && isExit(recipe.exit) ? recipe.exit : exitOf(lifeNow);
  const chip = (on: boolean) => "mojilab-chip press " + (on ? "mojilab-chip--on" : "");

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-3">
        <div className="mojilab-kao-stage" style={{ "--h": recipe.hue } as CSSProperties} aria-live="polite">
          <button type="button" onClick={surprise} className="mojilab-mini press">🎲 Surprise</button>
          <KaoShown r={recipe} className="text-[34px]" />
        </div>
        <p className="mojilab-label">Rendu</p>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4">
          {LOOKS.map((l) => (
            <button key={l} type="button" aria-pressed={recipe.look === l} onClick={() => set({ look: l })} className={chip(recipe.look === l)}>{LOOK_NAMES[l]}</button>
          ))}
        </div>
        {PIECES.map((p, i) => (
          <div key={i}>
            <p className="mojilab-label">{p.name}</p>
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4">
              {p.opts.map((o, j) => (
                <button key={j} type="button" aria-label={`${p.name} : ${o || "rien"}`} aria-pressed={sel[i] === j} onClick={() => pick(i, j)} className={"mojilab-piece press " + (sel[i] === j ? "mojilab-piece--on" : "")}>
                  {o || "·"}
                </button>
              ))}
            </div>
          </div>
        ))}
        <p className="mojilab-label">Il vit…</p>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Façon de vivre">
          {LIVES2.map(([name, value]) => (
            <button key={value} type="button" role="radio" aria-checked={recipe.life === value} onClick={() => set({ life: value })} className={chip(recipe.life === value)}>
              {value === "auto" && recipe.life === "auto" ? `Auto · ${lifeName(lifeNow)}` : name}
            </button>
          ))}
        </div>
        <p className="mojilab-label">Sa sortie de l'écran</p>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4" role="radiogroup" aria-label="Sortie de l'écran">
          <button type="button" role="radio" aria-checked={recipe.exit === null} onClick={() => set({ exit: null })} className={chip(recipe.exit === null)}>
            {recipe.exit === null && exitNow ? `Auto · ${EXITS[exitNow]}` : "Auto"}
          </button>
          {(Object.keys(EXITS) as (keyof typeof EXITS)[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={recipe.exit === id} onClick={() => set({ exit: id })} className={chip(recipe.exit === id)}>{EXITS[id]}</button>
          ))}
          <button type="button" role="radio" aria-checked={recipe.exit === "none"} onClick={() => set({ exit: "none" })} className={chip(recipe.exit === "none")}>Aucune</button>
        </div>
        <p className="mojilab-label">Couleur</p>
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-0.5">
          {HUES2.map((h) => (
            <button key={h} type="button" aria-label={`Teinte ${h}`} aria-pressed={recipe.hue === h} onClick={() => set({ hue: h })} className={"mojilab-hue " + (recipe.hue === h ? "mojilab-hue--on" : "")} style={{ "--hh": h } as CSSProperties} />
          ))}
        </div>
      </div>
      <div className="mojilab-actions">
        <button type="button" onClick={onKeep} disabled={!recipe.text.trim() || busy} className="mojilab-btn mojilab-btn--main press disabled:opacity-50">＋ Garder</button>
      </div>
    </div>
  );
}
