import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { circ, HUES, IDEAS, MAT_NAMES, ANIM_NAMES, PARTS } from "./parts";
import { ANIMS, INKS, MATS, pack, toGrid, type Ink, type Item, type StickerRecipe } from "./render/recipe";
import { INK } from "./render/engine";
import type { DrawUi } from "./draft";
import { StickerView, stickerThumb } from "./StickerView";

/** Line widths, in 4096ths of the side: fine, medium, thick, very thick. */
const WIDTHS = [50, 106, 196, 328];
const INK_CHOICES: [Ink, string][] = [["ink", "Encre noire"], ["white", "Encre blanche"], ["pink", "Encre rose"]];
type Tool = "line" | "fill" | "ink" | "erase";
const TOOLS: [Tool, string, string][] = [["line", "✎", "trait"], ["fill", "⬤", "forme"], ["ink", "✒", "encre"], ["erase", "⌫", "gomme"]];
type Pane = "mat" | "anim" | "parts" | "ideas";
const PANES: Pane[] = ["mat", "anim", "parts", "ideas"];

export const blankSticker = (): StickerRecipe => ({ v: 1, kind: "sticker", mat: "gummy", hue: 330, glow: false, neon: false, shadow: true, anim: "none", items: [] });

/**
 * (⚗) The drawing workshop: drawn with a finger (line, filled shape, ink on it, eraser, four widths),
 * then a real material, a colour, glow or neon, an animation; ready pieces and whole ideas. The
 * sticker is a recipe (render/recipe.ts) kept in this tab until « Garder ».
 */
export function DrawTab({ recipe, onChange, onFresh, onKeep, onExport, busy, ui, onUi }: {
  recipe: StickerRecipe;
  onChange: (r: StickerRecipe) => void;
  /** A new creation starts (an idea, or all cleared): no longer the one being changed. */
  onFresh: (r: StickerRecipe) => void;
  onKeep: () => void;
  onExport: () => void;
  busy: boolean;
  /** (draft.ts) The tool, the pane… as left before a reload; told back as they change. */
  ui?: DrawUi;
  onUi?: (ui: DrawUi) => void;
}) {
  const [tool, setTool] = useState<Tool>(TOOLS.some(([t]) => t === ui?.tool) ? (ui!.tool as Tool) : "line");
  const [width, setWidth] = useState(Number.isInteger(ui?.width) && ui!.width >= 0 && ui!.width < WIDTHS.length ? ui!.width : 1);
  const [inkColour, setInkColour] = useState<Ink>(INKS.includes(ui?.ink as Ink) ? (ui!.ink as Ink) : "ink");
  const [round, setRound] = useState(0); // ▶: the animation played again
  const [pane, setPane] = useState<Pane>(PANES.includes(ui?.pane as Pane) ? (ui!.pane as Pane) : "mat");
  const [group, setGroup] = useState(ui?.group && PARTS.some((g) => g.name === ui.group) ? ui.group : PARTS[0].name);
  useEffect(() => onUi?.({ tool, width, ink: inkColour, pane, group }), [tool, width, inkColour, pane, group]); // eslint-disable-line react-hooks/exhaustive-deps
  const board = useRef<HTMLDivElement>(null);
  const stroke = useRef<{ pts: [number, number][]; item: Item } | null>(null);
  const set = (patch: Partial<StickerRecipe>) => onChange({ ...recipe, ...patch });

  const at = (e: ReactPointerEvent): [number, number] => {
    const r = board.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const first = at(e);
    const item: Item = {
      k: tool === "fill" ? "fill" : "line",
      l: tool === "ink" ? "ink" : tool === "erase" ? "erase" : "mat",
      p: pack([first]),
      w: tool === "ink" ? WIDTHS[Math.min(width, 1)] : tool === "fill" ? 0 : WIDTHS[width],
      ...(tool === "ink" ? { c: inkColour } : {}),
    };
    stroke.current = { pts: [first], item };
    set({ items: [...recipe.items, item] });
  };
  const move = (e: ReactPointerEvent) => {
    const s = stroke.current;
    if (!s) return;
    const p = at(e), last = s.pts[s.pts.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.006) return;
    s.pts.push(p);
    const item: Item = { ...s.item, p: pack(s.pts) };
    s.item = item;
    set({ items: [...recipe.items.slice(0, -1), item] });
  };
  const up = () => {
    const s = stroke.current;
    stroke.current = null;
    if (s && s.item.k === "fill" && s.pts.length < 3) set({ items: [...recipe.items.slice(0, -1), { ...s.item, k: "line", w: WIDTHS[width] }] });
  };

  // The materials, each shown on a ball of the chosen colour.
  const swatches = useMemo(() => {
    const ball = [{ k: "fill" as const, l: "mat" as const, p: pack(circ(0.5, 0.5, 0.34, 0.34, 60)), w: 0 }];
    return MATS.map((mat) => stickerThumb({ v: 1, kind: "sticker", mat, hue: recipe.hue, glow: mat === "neon", neon: false, shadow: true, anim: "none", items: ball }, 124));
  }, [recipe.hue]);
  const partThumbs = useMemo(() => {
    const g = PARTS.find((x) => x.name === group)!;
    return g.parts.map((p) => {
      let items = p.make();
      if (group !== "Formes" && group !== "Oreilles") items = zoom(items);
      const shown: StickerRecipe = { ...blankSticker(), mat: recipe.mat === "neon" ? "gummy" : recipe.mat, hue: recipe.hue, items: group === "Formes" || group === "Oreilles" || items.some((i) => i.l === "mat") ? items : [backdrop(), ...items] };
      return stickerThumb(shown, 112);
    });
  }, [group, recipe.mat, recipe.hue]);
  const ideaThumbs = useMemo(() => IDEAS.map((i) => stickerThumb(i.make(), 164)), []);

  const chip = (on: boolean) => "mojilab-chip press " + (on ? "mojilab-chip--on" : "");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-center gap-2 px-2.5 pb-1.5">
        <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Outil">
          {TOOLS.map(([id, glyph, name]) => (
            <button key={id} type="button" role="radio" aria-checked={tool === id} aria-label={name} onClick={() => setTool(id)} className={"mojilab-tool press " + (tool === id ? "mojilab-tool--on" : "")}>
              {glyph}
              <small>{name}</small>
            </button>
          ))}
        </div>
        {/* The preview plays 3 turns at each change; ▶ plays them again (a touch on the board draws). */}
        <div ref={board} className="mojilab-board" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <StickerView recipe={recipe} size={282} plays={3} replay={round} />
          {!recipe.items.length && <p className="mojilab-hint-text">Dessine au doigt ✎<br /><small>ou pioche dans Morceaux et Idées</small></p>}
          {tool === "ink" && (
            <div className="mojilab-inks" role="radiogroup" aria-label="Couleur de l'encre" onPointerDown={(e) => e.stopPropagation()}>
              {INK_CHOICES.map(([c, name]) => (
                <button key={c} type="button" role="radio" aria-checked={inkColour === c} aria-label={name} onClick={() => setInkColour(c)} className={`mojilab-ink ${inkColour === c ? "mojilab-ink--on" : ""}`} style={{ background: INK[c] }} />
              ))}
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          {WIDTHS.map((_, i) => (
            <button key={i} type="button" aria-label={["Fin", "Moyen", "Épais", "Très épais"][i]} aria-pressed={width === i} onClick={() => setWidth(i)} className={"mojilab-width press " + (width === i ? "mojilab-width--on" : "")}>
              <i style={{ width: [4, 8, 13, 19][i], height: [4, 8, 13, 19][i] }} />
            </button>
          ))}
          <button type="button" aria-label="Rejouer l'animation" onClick={() => setRound((r) => r + 1)} disabled={!recipe.items.length || recipe.anim === "none"} className="mojilab-width press text-[13px] disabled:opacity-40">▶</button>
          <button type="button" aria-label="Annuler le dernier trait" onClick={() => set({ items: recipe.items.slice(0, -1) })} disabled={!recipe.items.length} className="mojilab-width press disabled:opacity-40">↶</button>
          <button type="button" aria-label="Tout effacer" onClick={() => onFresh({ ...recipe, items: [] })} disabled={!recipe.items.length} className="mojilab-width press text-[13px] disabled:opacity-40">✕</button>
        </div>
      </div>

      <div className="mojilab-seg mx-4" role="tablist">
        {([["mat", "Matière"], ["anim", "Animation"], ["parts", "Morceaux"], ["ideas", "Idées"]] as [Pane, string][]).map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={pane === id} onClick={() => setPane(id)} className={pane === id ? "mojilab-seg--on" : ""}>{name}</button>
        ))}
      </div>

      <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-3">
        {pane === "mat" && (
          <>
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-2.5">
              {MATS.map((m, i) => (
                <button key={m} type="button" aria-pressed={recipe.mat === m} onClick={() => set({ mat: m })} className={"mojilab-mat press " + (recipe.mat === m ? "mojilab-mat--on" : "")}>
                  <img src={swatches[i]} alt="" />
                  {MAT_NAMES[m]}
                </button>
              ))}
            </div>
            <p className="mojilab-label">Couleur</p>
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-0.5">
              {HUES.map((h) => (
                <button key={h} type="button" aria-label={`Teinte ${h}`} aria-pressed={recipe.hue === h} onClick={() => set({ hue: h })} className={"mojilab-hue " + (recipe.hue === h ? "mojilab-hue--on" : "")} style={{ "--hh": h } as CSSProperties} />
              ))}
            </div>
            <p className="mojilab-label">Effets</p>
            <div className="flex flex-wrap gap-2 px-4">
              <button type="button" aria-pressed={recipe.glow} onClick={() => set({ glow: !recipe.glow })} className={chip(recipe.glow)}>✺ Glow</button>
              <button type="button" aria-pressed={recipe.neon} onClick={() => set({ neon: !recipe.neon })} className={chip(recipe.neon)}>◯ Néon (contour)</button>
              <button type="button" aria-pressed={recipe.shadow} onClick={() => set({ shadow: !recipe.shadow })} className={chip(recipe.shadow)}>▁ Ombre</button>
            </div>
          </>
        )}
        {pane === "anim" && (
          <div className="grid grid-cols-3 gap-2 px-4 pt-2.5" role="radiogroup" aria-label="Animation">
            {ANIMS.map((a) => (
              <button key={a} type="button" role="radio" aria-checked={recipe.anim === a} onClick={() => set({ anim: a })} className={chip(recipe.anim === a) + " justify-center"}>{ANIM_NAMES[a]}</button>
            ))}
          </div>
        )}
        {pane === "parts" && (
          <>
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-2.5">
              {PARTS.map((g) => (
                <button key={g.name} type="button" aria-pressed={group === g.name} onClick={() => setGroup(g.name)} className={chip(group === g.name)}>{g.name}</button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-2 px-4 pt-2.5">
              {PARTS.find((g) => g.name === group)!.parts.map((p, i) => (
                <button key={p.name} type="button" aria-label={`Ajouter : ${p.name}`} title={p.name} onClick={() => set({ items: [...recipe.items, ...p.make()] })} className="mojilab-part press">
                  <img src={partThumbs[i]} alt="" />
                </button>
              ))}
            </div>
          </>
        )}
        {pane === "ideas" && (
          <div className="grid grid-cols-3 gap-2.5 px-4 pt-2.5">
            {IDEAS.map((idea, i) => (
              <button key={idea.name} type="button" onClick={() => onFresh(idea.make())} className="mojilab-idea press">
                <img src={ideaThumbs[i]} alt="" />
                {idea.name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mojilab-actions">
        <button type="button" onClick={onExport} disabled={!recipe.items.length} className="mojilab-btn press disabled:opacity-50">Partager</button>
        <button type="button" onClick={onKeep} disabled={!recipe.items.length || busy} className="mojilab-btn mojilab-btn--main press disabled:opacity-50">＋ Garder</button>
      </div>
    </div>
  );
}

/** A face part, shown big in its tile. */
function zoom(items: Item[]): Item[] {
  const xs: number[] = [], ys: number[] = [];
  items.forEach((i) => i.p.forEach((v, n) => (n % 2 ? ys : xs).push(v / 4095)));
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const k = 0.62 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 0.15);
  return items.map((i) => ({ ...i, w: Math.min(1024, Math.round(i.w * k)), p: i.p.map((v, n) => toGrid(0.5 + (v / 4095 - (n % 2 ? cy : cx)) * k)) }));
}
/** A face part needs something to sit on. */
const backdrop = (): Item => ({ k: "fill", l: "mat", p: pack(circ(0.5, 0.5, 0.46)), w: 0 });
