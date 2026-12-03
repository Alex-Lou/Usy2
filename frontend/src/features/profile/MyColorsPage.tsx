import { useEffect, useRef, useState } from "react";
import { PageHeader } from "../../components/ui/PageHeader";
import { useAuth } from "../auth/useAuth";
import { ColorWheel } from "../messages/ColorWheel";
import type { Tint } from "../messages/messageColors";
import { APP_LOOK, inUse, PALETTES, sameColors, sampleStyle, tryAppColors, useAppColors, type AppColors } from "./appColors";

const COUNTS = [
  { count: 1, label: "1 couleur", hint: "l'accent" },
  { count: 2, label: "2 couleurs", hint: "+ le fond" },
  { count: 3, label: "3 couleurs", hint: "+ un reflet" },
] as const;
const ROLES = ["accent", "tint", "glint"] as const;
const LABELS = ["Accent", "Fond", "Reflet"];

/**
 * « Mes couleurs » (menu of my avatar): my own MemoCat colours, like MemoChat's Options › Couleurs.
 * Whatever is tried shows at once on the whole app; « Enregistrer » keeps it on my account,
 * leaving without it goes back to the saved ones. They win over the shared accent.
 */
export function MyColorsPage() {
  const { user } = useAuth();
  const { colors: saved, save } = useAppColors(user?.id);
  const [draft, setDraft] = useState<AppColors | null>(saved);
  const [state, setState] = useState<{ busy: boolean; text: string | null }>({ busy: false, text: null });
  // The saved ones may come from the server after the page opened: followed until something is tried.
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) setDraft(saved);
  }, [saved]);
  useEffect(() => tryAppColors(draft), [draft]);
  useEffect(() => () => tryAppColors(undefined), []); // left: my saved colours again

  const working = draft ?? APP_LOOK; // where the wheel stands
  const change = (next: AppColors | null) => {
    touched.current = true;
    setDraft(next);
    setState({ busy: false, text: null });
  };
  const slide = (i: number, t: Tint) => change({ ...working, [ROLES[i]]: t });
  // One more colour: its circle comes out beside the others (not hidden under one of them).
  const withCount = (count: AppColors["count"]): AppColors => {
    const next = { ...working, count };
    const same = (a: Tint, b: Tint) => a.hue === b.hue && a.sat === b.sat;
    if (count >= 2 && working.count < 2 && same(next.tint, next.accent)) next.tint = { hue: (next.accent.hue + 20) % 360, sat: 100 };
    if (count === 3 && working.count < 3 && same(next.glint, next.accent)) next.glint = { hue: (next.accent.hue + 60) % 360, sat: 100 };
    return next;
  };
  const palette = PALETTES.find((p) => sameColors(p.colors, draft));
  const dirty = !sameColors(draft, saved);

  async function submit() {
    setState({ busy: true, text: null });
    try {
      await save(draft);
      setState({ busy: false, text: "✓ Enregistré, sur tous tes appareils." });
    } catch {
      setState({ busy: false, text: "Pas enregistré : réessaie." });
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 pb-10">
      <PageHeader title="Mes couleurs" subtitle="Rien que chez toi, sur tous tes appareils. Elles passent avant la couleur commune." />

      {/* The page itself shows them; this card, what they colour. */}
      <section className="card flex flex-col gap-3 p-4" aria-hidden="true">
        <span className="font-display text-2xl font-bold text-grad">MemoCat</span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="btn-brand rounded-token px-4 py-2 text-sm font-semibold">Publier</span>
          <span className="chip border-primary text-sm font-semibold text-primary">Nous deux</span>
          <span className="text-sm text-primary underline">un lien</span>
        </div>
      </section>

      <section aria-labelledby="mc-count">
        <h2 id="mc-count" className="text-sm font-bold">Combien de couleurs ?</h2>
        <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="mc-count">
          {COUNTS.map((c) => {
            const on = draft !== null && draft.count === c.count;
            return (
              <button
                key={c.count}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => change(withCount(c.count))}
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
        <div className="mt-2 grid grid-cols-4 gap-x-1.5 gap-y-3">
          {PALETTES.map((p) => (
            <button key={p.name} type="button" onClick={() => change(p.colors)} aria-pressed={palette === p} className="flex flex-col items-center gap-1.5 text-[11.5px] press">
              <span className={"app-colors app-swatch " + (p.colors && p.colors.count >= 2 ? "" : "app-swatch--one ") + (palette === p ? "app-swatch--on" : "")} style={sampleStyle(p.colors)}>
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

      <section className="card flex flex-col items-center gap-2 px-3 py-4" aria-label="Sur mesure">
        <ColorWheel tints={inUse(working)} labels={LABELS} onChange={slide} />
        <p className="text-center text-xs text-text-muted">
          Fais glisser les cercles : le tour change la couleur, le centre l'adoucit.
        </p>
      </section>

      <div className="flex gap-2.5">
        <button type="button" onClick={() => change(null)} disabled={draft === null} className="card press flex-1 rounded-token py-3 text-sm font-semibold disabled:opacity-50">
          Turquoise d'origine
        </button>
        <button type="button" onClick={() => void submit()} disabled={!dirty || state.busy} className="btn-brand press flex-1 rounded-token py-3 text-sm font-bold disabled:opacity-60">
          {state.busy ? "…" : "Enregistrer"}
        </button>
      </div>
      {state.text && <p role="status" className="-mt-1 text-center text-xs text-text-muted">{state.text}</p>}
    </div>
  );
}
