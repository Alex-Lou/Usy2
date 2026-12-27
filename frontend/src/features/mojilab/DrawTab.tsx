import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { circ, HUES, IDEAS, MAT_NAMES, ANIM_NAMES, PARTS } from "./parts";
import { ANIMS, INKS, lookOf, looksIn, MATS, MAX_LOOKS, pack, stamp, toGrid, unpack, withLook, type Ink, type Item, type Mat, type StickerRecipe, type StrokeLook } from "./render/recipe";
import { INK } from "./render/engine";
import type { DrawUi } from "./draft";
import { StickerView, stickerThumb } from "./StickerView";
import { hitItem, isTouch, lassoItems } from "./select";

/** Line widths, in 4096ths of the side: fine, medium, thick, very thick. */
const WIDTHS = [50, 106, 196, 328];
const INK_CHOICES: [Ink, string][] = [["ink", "Encre noire"], ["white", "Encre blanche"], ["pink", "Encre rose"]];
type Tool = "line" | "fill" | "ink" | "erase" | "select";
const TOOLS: [Tool, string, string][] = [["line", "✎", "trait"], ["fill", "⬤", "forme"], ["ink", "✒", "encre"], ["erase", "⌫", "gomme"], ["select", "☝", "choisir"]];
/** Steps « ↶ » can take back. */
const UNDO_STEPS = 50;
type Pane = "mat" | "anim" | "parts" | "ideas";
const PANES: Pane[] = ["mat", "anim", "parts", "ideas"];

export const blankSticker = (): StickerRecipe => ({ v: 1, kind: "sticker", mat: "gummy", hue: 330, glow: false, neon: false, shadow: true, anim: "none", items: [] });

/**
 * (⚗) The drawing workshop: drawn with a finger (line, filled shape, ink on it, eraser, four widths),
 * then a real material, a colour, glow or neon, an animation; ready pieces and whole ideas. The
 * sticker is a recipe (render/recipe.ts) kept in this tab until « Garder ».
 * The material and colour chosen are the brush's: each new stroke or piece keeps its own, what is
 * already drawn does not change. « Choisir » takes drawn pieces (a touch, or a loop round them) to
 * give them another material, colour or ink, or to remove them; « ↶ » takes each step back.
 */
export function DrawTab({ recipe, onChange, onFresh, onKeep, onExport, busy, ui, onUi, onSay }: {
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
  /** A short word to the person (a toast). */
  onSay?: (text: string) => void;
}) {
  const [tool, setTool] = useState<Tool>(TOOLS.some(([t]) => t === ui?.tool) ? (ui!.tool as Tool) : "line");
  const [width, setWidth] = useState(Number.isInteger(ui?.width) && ui!.width >= 0 && ui!.width < WIDTHS.length ? ui!.width : 1);
  const [inkColour, setInkColour] = useState<Ink>(INKS.includes(ui?.ink as Ink) ? (ui!.ink as Ink) : "ink");
  const [round, setRound] = useState(0); // ▶: the animation played again
  const [pane, setPane] = useState<Pane>(PANES.includes(ui?.pane as Pane) ? (ui!.pane as Pane) : "mat");
  const [group, setGroup] = useState(ui?.group && PARTS.some((g) => g.name === ui.group) ? ui.group : PARTS[0].name);
  // The brush: the material and colour of what is drawn next.
  const [brush, setBrush] = useState<StrokeLook>(() => ({
    mat: MATS.includes(ui?.mat as Mat) ? (ui!.mat as Mat) : recipe.mat,
    hue: HUES.includes(ui?.hue as number) ? ui!.hue! : recipe.hue,
  }));
  useEffect(() => onUi?.({ tool, width, ink: inkColour, pane, group, mat: brush.mat, hue: brush.hue }), [tool, width, inkColour, pane, group, brush]); // eslint-disable-line react-hooks/exhaustive-deps
  const board = useRef<HTMLDivElement>(null);
  const stroke = useRef<{ pts: [number, number][]; item: Item; before: Item[]; items: Item[] } | null>(null);
  const set = (patch: Partial<StickerRecipe>) => onChange(stamp({ ...recipe, ...patch }));
  // « ↶ »: each step's items before and after; a step only taken back while the drawing is still its after.
  const history = useRef<{ before: Item[]; after: Item[] }[]>([]);
  const commit = (before: Item[], items: Item[], patch: Partial<StickerRecipe> = {}) => {
    history.current = [...history.current, { before, after: items }].slice(-UNDO_STEPS);
    set({ ...patch, items });
  };
  const undo = () => {
    const top = history.current[history.current.length - 1];
    if (top && top.after === recipe.items) {
      history.current = history.current.slice(0, -1);
      set({ items: top.before });
    } else {
      history.current = []; // changed elsewhere (an idea, a creation opened…): the last stroke, as always
      set({ items: recipe.items.slice(0, -1) });
    }
  };
  // « Choisir »: the pieces taken (by their place), only while the drawing is the one they were taken in.
  const [sel, setSel] = useState<{ items: Item[]; idx: number[] } | null>(null);
  const [loop, setLoop] = useState<[number, number][] | null>(null);
  const selected = tool === "select" && sel && sel.items === recipe.items ? sel.idx : [];
  const selMat = selected.filter((i) => recipe.items[i]?.l === "mat");
  const selInk = selected.filter((i) => recipe.items[i]?.l === "ink");
  const pickTool = (t: Tool) => {
    setTool(t);
    setSel(null);
  };
  /** The selection changed (its new items): kept taken. */
  const change = (items: Item[], idx: number[]) => {
    commit(recipe.items, items);
    setSel(idx.length ? { items, idx } : null);
  };
  /** A new look: the selected pieces take it (what was not changed stays), else the brush does. */
  const pickLook = (patch: Partial<StrokeLook>) => {
    if (!selMat.length) return setBrush((b) => ({ ...b, ...patch }));
    const items = recipe.items.map((it, i) => (selMat.includes(i) ? withLook(it, { ...lookOf(it, recipe), ...patch }, recipe) : it));
    if (!tooManyLooks({ ...recipe, items })) change(items, selected);
  };
  const pickInk = (c: Ink) => {
    if (!selInk.length) return setInkColour(c);
    change(recipe.items.map((it, i) => (selInk.includes(i) ? { ...it, c } : it)), selected);
  };
  const remove = () => change(recipe.items.filter((_, i) => !selected.includes(i)), []);
  /** What the material pane shows chosen: the selected pieces' look when they share it, else the brush's. */
  const shown: Partial<StrokeLook> = selMat.length
    ? (() => {
        const looks = selMat.map((i) => lookOf(recipe.items[i], recipe));
        return { mat: looks.every((l) => l.mat === looks[0].mat) ? looks[0].mat : undefined, hue: looks.every((l) => l.hue === looks[0].hue) ? looks[0].hue : undefined };
      })()
    : brush;
  const shownInk = selInk.length && selInk.every((i) => recipe.items[i].c === recipe.items[selInk[0]].c) ? recipe.items[selInk[0]].c : selInk.length ? undefined : inkColour;
  /** The first material piece of a drawing sets the sticker's own look: one look, written as before (version 1). */
  const firstLook = (): Partial<StickerRecipe> => (recipe.items.some((it) => it.l === "mat") ? {} : { mat: brush.mat, hue: brush.hue });
  const brushed = (it: Item, base: { mat: Mat; hue: number }): Item => (it.l === "mat" ? withLook(it, brush, base) : it);
  /** Whether this would bring one look too many (MAX_LOOKS, as the server): then said, and not done. */
  const tooManyLooks = (next: Pick<StickerRecipe, "mat" | "hue" | "items">): boolean => {
    const n = looksIn(next).size;
    if (n <= MAX_LOOKS || n <= looksIn(recipe).size) return false;
    onSay?.(`Déjà ${MAX_LOOKS} matières/couleurs : reprends-en une`);
    return true;
  };

  const at = (e: ReactPointerEvent): [number, number] => {
    const r = board.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const first = at(e);
    if (tool === "select") return setLoop([first]);
    const l = tool === "ink" ? "ink" : tool === "erase" ? "erase" : "mat";
    const patch = l === "mat" ? firstLook() : {};
    const base = { mat: patch.mat ?? recipe.mat, hue: patch.hue ?? recipe.hue };
    const item = brushed({
      k: tool === "fill" ? "fill" : "line",
      l,
      p: pack([first]),
      w: tool === "ink" ? WIDTHS[Math.min(width, 1)] : tool === "fill" ? 0 : WIDTHS[width],
      ...(tool === "ink" ? { c: inkColour } : {}),
    }, base);
    const items = [...recipe.items, item];
    if (tooManyLooks({ ...recipe, ...patch, items })) return;
    stroke.current = { pts: [first], item, before: recipe.items, items };
    set({ ...patch, items });
  };
  const move = (e: ReactPointerEvent) => {
    if (loop) {
      const p = at(e), last = loop[loop.length - 1];
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= 0.006) setLoop([...loop, p]);
      return;
    }
    const s = stroke.current;
    if (!s) return;
    const p = at(e), last = s.pts[s.pts.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.006) return;
    s.pts.push(p);
    const item: Item = { ...s.item, p: pack(s.pts) };
    s.item = item;
    s.items = [...recipe.items.slice(0, -1), item];
    set({ items: s.items });
  };
  const up = () => {
    if (loop) {
      setLoop(null);
      const idx = isTouch(loop) ? [hitItem(recipe.items, loop[0])].filter((i) => i >= 0) : lassoItems(recipe.items, loop);
      setSel(idx.length ? { items: recipe.items, idx } : null);
      return;
    }
    const s = stroke.current;
    stroke.current = null;
    if (!s) return;
    const items = s.item.k === "fill" && s.pts.length < 3 ? [...recipe.items.slice(0, -1), { ...s.item, k: "line" as const, w: WIDTHS[width] }] : s.items;
    history.current = [...history.current, { before: s.before, after: items }].slice(-UNDO_STEPS);
    if (items !== s.items) set({ items });
  };

  // The materials, each shown on a ball of the chosen colour.
  const swatches = useMemo(() => {
    const ball = [{ k: "fill" as const, l: "mat" as const, p: pack(circ(0.5, 0.5, 0.34, 0.34, 60)), w: 0 }];
    return MATS.map((mat) => stickerThumb({ v: 1, kind: "sticker", mat, hue: shown.hue ?? brush.hue, glow: mat === "neon", neon: false, shadow: true, anim: "none", items: ball }, 124));
  }, [shown.hue, brush.hue]);
  const partThumbs = useMemo(() => {
    const g = PARTS.find((x) => x.name === group)!;
    return g.parts.map((p) => {
      let items = p.make();
      if (group !== "Formes" && group !== "Oreilles") items = zoom(items);
      const thumb: StickerRecipe = { ...blankSticker(), mat: brush.mat === "neon" ? "gummy" : brush.mat, hue: brush.hue, items: group === "Formes" || group === "Oreilles" || items.some((i) => i.l === "mat") ? items : [backdrop(), ...items] };
      return stickerThumb(thumb, 112);
    });
  }, [group, brush.mat, brush.hue]);
  const ideaThumbs = useMemo(() => IDEAS.map((i) => stickerThumb(i.make(), 164)), []);

  const chip = (on: boolean) => "mojilab-chip press " + (on ? "mojilab-chip--on" : "");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-center gap-2 px-2.5 pb-1.5">
        <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Outil">
          {TOOLS.map(([id, glyph, name]) => (
            <button key={id} type="button" role="radio" aria-checked={tool === id} aria-label={name} onClick={() => pickTool(id)} className={"mojilab-tool press " + (tool === id ? "mojilab-tool--on" : "")}>
              {glyph}
              <small>{name}</small>
            </button>
          ))}
        </div>
        {/* The preview plays 3 turns at each change; ▶ plays them again (a touch on the board draws). */}
        <div ref={board} className="mojilab-board" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <StickerView recipe={recipe} size={282} plays={3} replay={round} />
          {!recipe.items.length && <p className="mojilab-hint-text">Dessine au doigt ✎<br /><small>ou pioche dans Morceaux et Idées</small></p>}
          {tool === "select" && (
            <svg className="mojilab-sel" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
              {selected.map((i) => {
                const it = recipe.items[i], pts = unpack(it.p);
                const d = "M" + pts.map(([x, y]) => `${x} ${y}`).join(" L") + (it.k === "fill" && pts.length > 2 ? " Z" : "");
                return <path key={i} d={d} />;
              })}
              {loop && <path className="mojilab-sel-loop" d={"M" + loop.map(([x, y]) => `${x} ${y}`).join(" L")} />}
            </svg>
          )}
          {tool === "select" && !selected.length && !loop && !!recipe.items.length && <p className="mojilab-sel-hint">Touche ou entoure un morceau</p>}
          {(tool === "ink" || selInk.length > 0) && (
            <div className="mojilab-inks" role="radiogroup" aria-label="Couleur de l'encre" onPointerDown={(e) => e.stopPropagation()}>
              {INK_CHOICES.map(([c, name]) => (
                <button key={c} type="button" role="radio" aria-checked={shownInk === c} aria-label={name} onClick={() => pickInk(c)} className={`mojilab-ink ${shownInk === c ? "mojilab-ink--on" : ""}`} style={{ background: INK[c] }} />
              ))}
            </div>
          )}
          {selected.length > 0 && (
            <div className="mojilab-sel-bar" onPointerDown={(e) => e.stopPropagation()}>
              <span role="status">{selected.length === 1 ? "1 morceau" : `${selected.length} morceaux`}</span>
              <button type="button" onClick={remove} className="mojilab-sel-remove press" aria-label="Supprimer la sélection">🗑</button>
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
          <button type="button" aria-label="Annuler" onClick={undo} disabled={!recipe.items.length && history.current[history.current.length - 1]?.after !== recipe.items} className="mojilab-width press disabled:opacity-40">↶</button>
          <button type="button" aria-label="Tout effacer" onClick={() => onFresh({ ...recipe, v: 1, mat: brush.mat, hue: brush.hue, items: [] })} disabled={!recipe.items.length} className="mojilab-width press text-[13px] disabled:opacity-40">✕</button>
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
            {selMat.length > 0 && <p className="mojilab-label">Pour la sélection</p>}
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-2.5">
              {MATS.map((m, i) => (
                <button key={m} type="button" aria-pressed={shown.mat === m} onClick={() => pickLook({ mat: m })} className={"mojilab-mat press " + (shown.mat === m ? "mojilab-mat--on" : "")}>
                  <img src={swatches[i]} alt="" />
                  {MAT_NAMES[m]}
                </button>
              ))}
            </div>
            <p className="mojilab-label">Couleur</p>
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-0.5">
              {HUES.map((h) => (
                <button key={h} type="button" aria-label={`Teinte ${h}`} aria-pressed={shown.hue === h} onClick={() => pickLook({ hue: h })} className={"mojilab-hue " + (shown.hue === h ? "mojilab-hue--on" : "")} style={{ "--hh": h } as CSSProperties} />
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
                <button key={p.name} type="button" aria-label={`Ajouter : ${p.name}`} title={p.name} onClick={() => {
                  const patch = firstLook();
                  const base = { mat: patch.mat ?? recipe.mat, hue: patch.hue ?? recipe.hue };
                  const items = [...recipe.items, ...p.make().map((it) => brushed(it, base))];
                  if (!tooManyLooks({ ...recipe, ...patch, items })) commit(recipe.items, items, patch);
                }} className="mojilab-part press">
                  <img src={partThumbs[i]} alt="" />
                </button>
              ))}
            </div>
          </>
        )}
        {pane === "ideas" && (
          <div className="grid grid-cols-3 gap-2.5 px-4 pt-2.5">
            {IDEAS.map((idea, i) => (
              <button key={idea.name} type="button" onClick={() => {
                const r = idea.make();
                setBrush({ mat: r.mat, hue: r.hue });
                onFresh(r);
              }} className="mojilab-idea press">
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
