import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import type { SkySetting } from "./messageScene";
import { readScenePalette } from "./palette";
import type { SceneDef, ScenePalette } from "./sceneTypes";
import { FAMOUS, SKY_LEVELS, ZODIAC, skyFigure, type MyFigure, type SkyFigure } from "./sky";
import { SkyWorkshop } from "./SkyWorkshop";

type Thumbs = (f: SkyFigure) => SceneDef["thumb"];

/**
 * Options › Scène vivante, under « Constellation » or the figure's tile: how bright it shows and, for
 * the figure, which one (the twelve of the zodiac, four famous ones, mine) or a new one to draw.
 * Tried at once behind the page, kept with « Enregistrer », like the rest.
 */
export function SkyOptions({ value, onChange, withFigure, mine, onAdd, onRemove }: {
  value: SkySetting;
  onChange: (next: SkySetting) => void;
  /** « Bélier »'s scene (a figure), not « Constellation » (drawn by the conversation). */
  withFigure: boolean;
  mine: MyFigure[];
  onAdd: (f: SkyFigure) => string;
  onRemove: (id: string) => void;
}) {
  const [thumbs, setThumbs] = useState<Thumbs | null>(null);
  const [palette] = useState(readScenePalette);
  const [drawing, setDrawing] = useState(false);
  useEffect(() => {
    if (!withFigure) return;
    let alive = true;
    import("./scenes")
      .then((m) => alive && setThumbs(() => m.skyThumb))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [withFigure]);

  const pick = (fig: string) => onChange({ ...value, fig });
  const chosenMine = mine.find((f) => f.id === value.fig);
  const tile = (id: string, f: SkyFigure) => (
    <button key={id} type="button" role="radio" aria-checked={value.fig === id} onClick={() => pick(id)} className="flex min-w-0 flex-col items-center gap-1 text-[11.5px] press">
      <span className={"msg-field msg-count msg-scene-tile " + (value.fig === id ? "msg-count--on" : "")}>{thumbs && <FigureThumb f={f} thumbs={thumbs} palette={palette} />}</span>
      <span className={"w-full truncate text-center " + (value.fig === id ? "font-bold" : "text-text-muted")}>{f.name}</span>
    </button>
  );
  const group = (title: string, ids: string[]) => (
    <>
      <p className="text-[12px] font-semibold text-text-muted">{title}</p>
      <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-label={title}>
        {ids.map((id) => tile(id, skyFigure(id)!))}
      </div>
    </>
  );

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Intensité de la constellation">
        <span className="mr-auto text-[13px] font-semibold">Intensité</span>
        {SKY_LEVELS.map((l, i) => (
          <button key={l.label} type="button" role="radio" aria-checked={value.level === i} onClick={() => onChange({ ...value, level: i })} className={"msg-field msg-count rounded-full px-3.5 py-1.5 text-[13px] font-semibold press " + (value.level === i ? "msg-count--on" : "")}>
            {l.label}
          </button>
        ))}
      </div>
      {withFigure && (
        <>
          <p className="text-xs text-text-muted">La figure s'allume étoile par étoile, de la plus brillante à la plus faible, puis se trace. Rien que sur ce téléphone.</p>
          {group("Zodiaque", ZODIAC)}
          {group("Célèbres", FAMOUS)}
          <p className="text-[12px] font-semibold text-text-muted">Les tiennes</p>
          <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-label="Les tiennes">
            {mine.map((f) => tile(f.id, f))}
            <button type="button" onClick={() => setDrawing(true)} className="flex flex-col items-center gap-1 text-[11.5px] press">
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
function FigureThumb({ f, thumbs, palette }: { f: SkyFigure; thumbs: Thumbs; palette: ScenePalette }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const draw = useMemo(() => thumbs(f), [thumbs, f]);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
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
