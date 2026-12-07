import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { SCENE_LIST, type SceneId } from "./messageScene";
import { readScenePalette } from "./palette";
import type { SceneDef, ScenePalette } from "./sceneTypes";
import type { SkyFigure } from "./sky";

/**
 * Options → « Scène vivante » (inside its section, which has its title): none (MemoChat as before) or one of the eight. The one picked shows
 * at once behind the whole screen, like the colours and the background: a calm backdrop that does
 * not react to the conversation (the bubbles have their own effects).
 */
export function ScenePicker({ value, onChange, figure }: { value: SceneId | null; onChange: (id: SceneId | null) => void; /** the figure chosen, for the Constellation tile's picture */ figure: SkyFigure }) {
  const [defs, setDefs] = useState<Record<SceneId, SceneDef> | null>(null);
  const [skyThumb, setSkyThumb] = useState<((f: SkyFigure) => SceneDef["thumb"]) | null>(null);
  const figureThumb = useMemo(() => skyThumb?.(figure), [skyThumb, figure]);
  const [palette] = useState(readScenePalette); // read once for the eight little pictures
  useEffect(() => {
    let alive = true;
    import("./scenes")
      .then((m) => {
        if (!alive) return;
        setDefs(m.SCENES);
        setSkyThumb(() => m.skyThumb);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-xs text-text-muted">
        Un décor qui vit doucement par-dessus ton fond, sans réagir à nos messages (les bulles ont leurs propres effets). Rien que sur ce téléphone ; « Aucune » laisse MemoChat comme avant.
      </p>
      <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-label="Scène vivante">
        <button type="button" role="radio" aria-checked={value === null} onClick={() => onChange(null)} className="flex flex-col items-center gap-1 text-[11.5px] press">
          <span className={"msg-field msg-count msg-scene-tile grid place-items-center " + (value === null ? "msg-count--on" : "")}>
            <Icon name="x" size={18} className="text-text-muted" />
          </span>
          <span className={value === null ? "font-bold" : "text-text-muted"}>Aucune</span>
        </button>
        {SCENE_LIST.filter((s) => s.id !== "belier").map((s) => {
          // « Constellation » is one tile: our sky or a figure (its own menu, SkyOptions, says which)
          const sky = s.id === "constellation", on = value === s.id || (sky && value === "belier");
          return (
            <button key={s.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(sky && on ? value : sky ? "belier" : s.id)} className="flex flex-col items-center gap-1 text-[11.5px] press">
              <span className={"msg-field msg-count msg-scene-tile " + (on ? "msg-count--on" : "")}>
                {defs && <Thumb def={defs[s.id]} draw={sky && value === "belier" ? figureThumb : undefined} palette={palette} />}
              </span>
              <span className={on ? "font-bold" : "text-text-muted"}>{s.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Its little picture, in my colours. */
function Thumb({ def, draw, palette }: { def: SceneDef; draw?: SceneDef["thumb"]; palette: ScenePalette }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const size = 64, dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    try {
      g.clearRect(0, 0, size, size);
      (draw ?? def.thumb)(g, size, palette);
    } catch {
      // a picture that cannot be drawn stays empty
    }
  }, [def, draw, palette]);
  return <canvas ref={ref} className="h-full w-full" />;
}
