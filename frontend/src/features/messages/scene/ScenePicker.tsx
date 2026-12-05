import { useEffect, useRef, useState } from "react";
import { Icon } from "../../../components/ui/Icon";
import { SCENE_LIST, type SceneId } from "./messageScene";
import { emitScene } from "./sceneBus";
import { readScenePalette } from "./palette";
import type { SceneDef, ScenePalette } from "./sceneTypes";

/**
 * Options → « Scène vivante »: none (MemoChat as before) or one of the seven. The one picked shows
 * at once behind the whole screen, like the colours and the background; « Démo » plays its moments
 * (someone types, a message, a reaction, read, a reply) without sending anything.
 */
export function ScenePicker({ value, onChange }: { value: SceneId | null; onChange: (id: SceneId | null) => void }) {
  const [defs, setDefs] = useState<Record<SceneId, SceneDef> | null>(null);
  const [palette] = useState(readScenePalette); // read once for the seven little pictures
  useEffect(() => {
    let alive = true;
    import("./scenes")
      .then((m) => alive && setDefs(m.SCENES))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section aria-labelledby="msg-scene" className="flex flex-col gap-2.5">
      <div>
        <h2 id="msg-scene" className="text-[17px] font-bold">Scène vivante</h2>
        <p className="mt-0.5 text-xs text-text-muted">
          Des particules par-dessus ton fond, qui vivent avec vos messages. Rien que sur ce téléphone ; « Aucune » laisse MemoChat comme avant.
        </p>
      </div>
      <div className="grid grid-cols-4 gap-x-1.5 gap-y-2.5" role="radiogroup" aria-labelledby="msg-scene">
        <button type="button" role="radio" aria-checked={value === null} onClick={() => onChange(null)} className="flex flex-col items-center gap-1 text-[11.5px] press">
          <span className={"msg-field msg-count msg-scene-tile grid place-items-center " + (value === null ? "msg-count--on" : "")}>
            <Icon name="x" size={18} className="text-text-muted" />
          </span>
          <span className={value === null ? "font-bold" : "text-text-muted"}>Aucune</span>
        </button>
        {SCENE_LIST.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={value === s.id} onClick={() => onChange(s.id)} className="flex flex-col items-center gap-1 text-[11.5px] press">
            <span className={"msg-field msg-count msg-scene-tile " + (value === s.id ? "msg-count--on" : "")}>
              {defs && <Thumb def={defs[s.id]} palette={palette} />}
            </span>
            <span className={value === s.id ? "font-bold" : "text-text-muted"}>{s.name}</span>
          </button>
        ))}
      </div>
      {value && (
        <button type="button" onClick={() => emitScene({ type: "demo" })} className="msg-field flex items-center justify-center gap-2 self-center rounded-full px-4 py-2 text-[13px] font-semibold press">
          <Icon name="play" size={14} />
          Démo : voir comment elle réagit
        </button>
      )}
    </section>
  );
}

/** Its little picture, in my colours. */
function Thumb({ def, palette }: { def: SceneDef; palette: ScenePalette }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const size = 64, dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    try {
      def.thumb(g, size, palette);
    } catch {
      // a picture that cannot be drawn stays empty
    }
  }, [def, palette]);
  return <canvas ref={ref} className="h-full w-full" />;
}
