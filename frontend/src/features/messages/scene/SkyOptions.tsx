import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import type { SkySetting } from "./messageScene";
import { readScenePalette } from "./palette";
import type { SceneDef, ScenePalette } from "./sceneTypes";
import { FAMOUS, SKY_LEVELS, ZODIAC, skyFigure, type MyFigure, type SkyFigure } from "./sky";
import { SkyWorkshop } from "./SkyWorkshop";

type Thumbs = (f: SkyFigure) => SceneDef["thumb"];
type SkyScene = "constellation" | "belier";

/**
 * Options › Scène vivante › Constellation: its own little menu, folding, under the scenes (only while
 * Constellation is chosen). Which sky: « Notre ciel » (drawn by our messages) or a figure (the twelve
 * of the zodiac, four famous ones, mine, or a new one to draw; the Bélier unless chosen), and how
 * bright. Tried at once behind the page, kept with « Enregistrer », like the rest.
 * (« Notre ciel » is the scene `constellation`, a figure the scene `belier`, as they were kept before.)
 */
export function SkyOptions({ scene, onScene, value, onChange, mine, onAdd, onRemove }: {
  scene: SkyScene;
  onScene: (id: SkyScene) => void;
  value: SkySetting;
  onChange: (next: SkySetting) => void;
  mine: MyFigure[];
  onAdd: (f: SkyFigure) => string;
  onRemove: (id: string) => void;
}) {
  const [thumbs, setThumbs] = useState<{ fig: Thumbs; ours: SceneDef["thumb"] } | null>(null);
  const [palette] = useState(readScenePalette);
  const [drawing, setDrawing] = useState(false);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let alive = true;
    import("./scenes")
      .then((m) => alive && setThumbs({ fig: m.skyThumb, ours: m.SCENES.constellation.thumb }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const figure = scene === "belier";
  const pick = (fig: string) => {
    onChange({ ...value, fig });
    if (!figure) onScene("belier");
  };
  const chosenMine = figure ? mine.find((f) => f.id === value.fig) : undefined;
  const chosenName = !figure ? "Notre ciel" : (skyFigure(value.fig) ?? mine.find((f) => f.id === value.fig) ?? skyFigure(ZODIAC[0])!).name;
  const tileBox = "flex min-w-0 flex-col items-center gap-1 text-[11.5px] press";
  const tile = (id: string, f: SkyFigure) => {
    const on = figure && value.fig === id;
    return (
      <button key={id} type="button" role="radio" aria-checked={on} onClick={() => pick(id)} className={tileBox}>
        <span className={"msg-field msg-count msg-scene-tile " + (on ? "msg-count--on" : "")}>{thumbs && <FigureThumb draw={thumbs.fig} f={f} palette={palette} />}</span>
        <span className={"w-full truncate text-center " + (on ? "font-bold" : "text-text-muted")}>{f.name}</span>
      </button>
    );
  };
  const group = (title: string, ids: string[]) => (
    <>
      <p className="text-[12px] font-semibold text-text-muted">{title}</p>
      <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-label={title}>
        {ids.map((id) => tile(id, skyFigure(id)!))}
      </div>
    </>
  );

  return (
    <div className="msg-field flex flex-col gap-2.5 rounded-2xl px-3 py-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-2 text-left press">
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-bold">Ta constellation</span>
          <span className="block truncate text-xs text-text-muted">
            {chosenName} · {SKY_LEVELS[value.level]?.label.toLowerCase()}
          </span>
        </span>
        <Icon name="chevronDown" size={18} className={"shrink-0 text-text-muted transition-transform " + (open ? "rotate-180" : "")} />
      </button>
      {open && (
        <>
          <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Intensité de la constellation">
            <span className="mr-auto text-[13px] font-semibold">Intensité</span>
            {SKY_LEVELS.map((l, i) => (
              <button key={l.label} type="button" role="radio" aria-checked={value.level === i} onClick={() => onChange({ ...value, level: i })} className={"msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (value.level === i ? "msg-count--on" : "")}>
                {l.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-text-muted">Une figure s'allume étoile par étoile, de la plus brillante à la plus faible, puis se trace. « Notre ciel » : chaque message y pose une étoile. Rien que sur ce téléphone.</p>
          <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-label="Notre ciel">
            <button type="button" role="radio" aria-checked={!figure} onClick={() => onScene("constellation")} className={tileBox}>
              <span className={"msg-field msg-count msg-scene-tile " + (!figure ? "msg-count--on" : "")}>{thumbs && <FigureThumb draw={null} ours={thumbs.ours} palette={palette} />}</span>
              <span className={"w-full truncate text-center " + (!figure ? "font-bold" : "text-text-muted")}>Notre ciel</span>
            </button>
          </div>
          {group("Zodiaque", ZODIAC)}
          {group("Célèbres", FAMOUS)}
          <p className="text-[12px] font-semibold text-text-muted">Les tiennes</p>
          <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-label="Les tiennes">
            {mine.map((f) => tile(f.id, f))}
            <button type="button" onClick={() => setDrawing(true)} className={tileBox}>
              <span className="msg-field msg-count msg-scene-tile grid place-items-center">
                <Icon name="plus" size={20} className="text-text-muted" />
              </span>
              <span className="text-text-muted">Dessiner</span>
            </button>
          </div>
          {chosenMine && (
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(`Effacer « ${chosenMine.name} » de ce téléphone ?`)) return;
                pick(ZODIAC[0]);
                onRemove(chosenMine.id);
              }}
              className="msg-field flex items-center gap-1.5 self-start rounded-full px-3.5 py-1.5 text-[13px] font-semibold press"
            >
              <Icon name="trash" size={13} />
              Effacer « {chosenMine.name} »
            </button>
          )}
        </>
      )}
      {drawing && (
        <SkyWorkshop
          onClose={() => setDrawing(false)}
          onKeep={(f) => {
            try {
              pick(onAdd(f));
              setDrawing(false);
            } catch (e) {
              window.alert(e instanceof Error ? e.message : "Pas gardée.");
            }
          }}
        />
      )}
    </div>
  );
}

/** A figure's little picture, in my colours. */
function FigureThumb({ draw: thumbs, f, ours, palette }: { draw: Thumbs | null; f?: SkyFigure; ours?: SceneDef["thumb"]; palette: ScenePalette }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = useMemo(() => (thumbs && f ? thumbs(f) : ours), [thumbs, f, ours]);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g || !draw) return;
    const size = 64, dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    try {
      draw(g, size, palette);
    } catch {
      // a picture that cannot be drawn stays empty
    }
  }, [draw, palette]);
  return <canvas ref={ref} className="h-full w-full" />;
}
