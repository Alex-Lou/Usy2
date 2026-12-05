import { ColorWheel } from "../messages/ColorWheel";
import { LumSlider } from "../messages/LumSlider";
import type { Tint } from "../messages/messageColors";
import { APP_LOOK, inUse, LUM_AS_ALWAYS, lumOf, PALETTES, sameHues, sampleStyle, withLum, type AppColors } from "./appColors";

const COUNTS = [
  { count: 1, label: "1 couleur", hint: "l'accent" },
  { count: 2, label: "2 couleurs", hint: "+ le fond" },
  { count: 3, label: "3 couleurs", hint: "+ un reflet" },
] as const;
const ROLES = ["accent", "tint", "glint"] as const;
const LABELS = ["Accent", "Fond", "Reflet"];

/**
 * MemoCat's colours to choose (« Mes couleurs », and the Style de MemoCat for both): how many, the
 * palettes, how dark or light (under them: a palette keeps it), the wheel. {@code value} null:
 * MemoCat's own turquoise, as it always was.
 */
export function AppColorsPicker({ value, onChange }: { value: AppColors | null; onChange: (next: AppColors | null) => void }) {
  const working = value ?? APP_LOOK; // where the wheel stands
  const slide = (i: number, t: Tint) => onChange({ ...working, [ROLES[i]]: t });
  // One more colour: its circle comes out beside the others (not hidden under one of them).
  const withCount = (count: AppColors["count"]): AppColors => {
    const next = { ...working, count };
    const same = (a: Tint, b: Tint) => a.hue === b.hue && a.sat === b.sat;
    if (count >= 2 && working.count < 2 && same(next.tint, next.accent)) next.tint = { hue: (next.accent.hue + 20) % 360, sat: 100 };
    if (count === 3 && working.count < 3 && same(next.glint, next.accent)) next.glint = { hue: (next.accent.hue + 60) % 360, sat: 100 };
    return next;
  };
  const lum = lumOf(value);
  // The turquoise is MemoCat's own: chosen darker or lighter, it is kept as colours.
  const pick = (colors: AppColors | null) => onChange(colors ? withLum(colors, lum) : lum === LUM_AS_ALWAYS ? null : withLum(APP_LOOK, lum));
  const palette = PALETTES.find((p) => (p.colors ? sameHues(p.colors, value) : value === null || sameHues(APP_LOOK, value)));

  return (
    <>
      <section aria-labelledby="mc-count">
        <h2 id="mc-count" className="text-sm font-bold">Combien de couleurs ?</h2>
        <div className="mt-2.5 grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="mc-count">
          {COUNTS.map((c) => {
            const on = value !== null && value.count === c.count;
            return (
              <button
                key={c.count}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(withCount(c.count))}
                className={"card press rounded-token px-2 pb-2 pt-2.5 text-center " + (on ? "border-primary" : "")}
              >
                <span className="app-colors app-count-bar" style={sampleStyle(withCount(c.count))}>
                  {ROLES.slice(0, c.count).map((r) => <i key={r} className={r} />)}
                </span>
                <b className="mt-1.5 block text-sm">{c.label}</b>
                <span className="block text-[11px] text-text-muted">{c.hint}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="mc-palettes">
        <h2 id="mc-palettes" className="text-sm font-bold">Palettes</h2>
        <div className="mt-2.5 grid grid-cols-4 gap-x-1.5 gap-y-4">
          {PALETTES.map((p) => (
            <button key={p.name} type="button" onClick={() => pick(p.colors)} aria-pressed={palette === p} className="flex flex-col items-center gap-1.5 text-[11.5px] press">
              <span className={"app-colors app-swatch " + (p.colors && p.colors.count >= 2 ? "" : "app-swatch--one ") + (palette === p ? "app-swatch--on" : "")} style={sampleStyle(withLum(p.colors ?? APP_LOOK, lum))}>
                {p.colors?.count === 3 && <i className="app-swatch-glint" />}
              </span>
              <span className={palette === p ? "font-bold" : "text-text-muted"}>{p.name}</span>
            </button>
          ))}
          <span className="flex flex-col items-center gap-1.5 text-[11.5px]">
            <span className={"app-swatch app-swatch--custom " + (palette ? "" : "app-swatch--on")} aria-hidden="true" />
            <span className={palette ? "text-text-muted" : "font-bold"}>Sur mesure</span>
          </span>
        </div>
      </section>

      <section aria-labelledby="mc-lum">
        <h2 id="mc-lum" className="text-sm font-bold">Plus foncées ou plus claires</h2>
        <div className="card mt-2 px-3 py-3">
          <LumSlider tone="app" value={lum} sample={sampleStyle(value)} onChange={(next) => onChange(next === LUM_AS_ALWAYS && value === null ? null : withLum(working, next))} />
        </div>
      </section>

      <section className="card flex flex-col items-center gap-2 px-3 py-4" aria-label="Sur mesure">
        <ColorWheel tints={inUse(working)} labels={LABELS} onChange={slide} />
        <p className="text-center text-xs text-text-muted">
          Fais glisser les cercles : le tour change la couleur, le centre l'adoucit.
        </p>
      </section>
    </>
  );
}
