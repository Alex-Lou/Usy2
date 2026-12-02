import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { StonePawButton } from "../calls/CallButtons";
import { ColorWheel } from "./ColorWheel";
import { MsgIcon } from "./icons";
import { applyColors, EMERALD, inUse, PALETTES, sameColors, sampleStyle, type MessageColors, type Tint } from "./messageColors";

const COUNTS = [
  { count: 1, label: "1 couleur", hint: "tout pareil" },
  { count: 2, label: "2 couleurs", hint: "boutons + verre" },
  { count: 3, label: "3 couleurs", hint: "+ un reflet" },
] as const;
const ROLES = ["stone", "glass", "glow"] as const;

/**
 * ⋮ → Options: my MemoChat colours (theirs stay theirs). Whatever is tried shows at once on the
 * whole screen, a preview on top; « Enregistrer » keeps it on my account, leaving without it
 * goes back to the saved ones.
 */
export function OptionsView({ saved, onSave, onBack, partnerName }: {
  saved: MessageColors;
  onSave: (colors: MessageColors) => Promise<void>;
  onBack: () => void;
  partnerName: string;
}) {
  const [draft, setDraft] = useState(saved);
  const [state, setState] = useState<{ busy: boolean; text: string | null }>({ busy: false, text: null });
  const keep = useRef(saved);
  keep.current = saved;
  useEffect(() => applyColors(draft), [draft]);
  useEffect(() => () => applyColors(keep.current), []); // left without saving: the saved ones again

  const preview = useRef<HTMLDivElement>(null);
  useEffect(() => preview.current?.setAttribute("inert", ""), []); // only to look at

  const change = (next: MessageColors) => {
    setDraft(next);
    setState({ busy: false, text: null });
  };
  const slide = (i: number, t: Tint) => change({ ...draft, [ROLES[i]]: t });
  // One more colour: its circle comes out beside the others (not hidden under one of them).
  const withCount = (count: MessageColors["count"]): MessageColors => {
    const next = { ...draft, count };
    const same = (a: Tint, b: Tint) => a.hue === b.hue && a.sat === b.sat;
    if (count >= 2 && draft.count < 2 && same(next.glass, next.stone)) next.glass = { hue: (next.stone.hue + 25) % 360, sat: next.stone.sat };
    if (count === 3 && draft.count < 3 && same(next.glow, next.glass)) next.glow = { hue: (next.glass.hue + 70) % 360, sat: next.glass.sat };
    return next;
  };
  const palette = PALETTES.find((p) => sameColors(p.colors, draft));
  const dirty = !sameColors(draft, saved);
  const labels = draft.count === 1 ? ["Tout"] : ["Boutons", "Verre", "Reflet"];

  async function save() {
    setState({ busy: true, text: null });
    try {
      await onSave(draft);
      setState({ busy: false, text: "✓ Enregistré, sur tous tes appareils." });
    } catch {
      setState({ busy: false, text: "Pas enregistré : réessaie." });
    }
  }

  return (
    <>
      <header className="msg-bar flex shrink-0 items-center gap-2 px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Retour" className="grid h-10 w-10 place-items-center rounded-full press">
          <Icon name="chevronLeft" size={22} />
        </button>
        <h1 className="text-[15px] font-bold">Options</h1>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-md flex-col gap-4 px-4 pb-10 pt-4">
          <div>
            <h2 className="text-[17px] font-bold">Couleurs</h2>
            <p className="mt-0.5 text-xs text-text-muted">Rien que chez toi : {partnerName} garde les siennes.</p>
          </div>

          <div ref={preview} className="msg-field pointer-events-none rounded-[18px] px-3 pb-3 pt-2" aria-hidden="true">
            <div className="flex justify-end gap-1">
              <StonePawButton label="Appel vocal" onClick={() => {}}><MsgIcon name="phone" size={15} /></StonePawButton>
              <StonePawButton label="Appel vidéo" onClick={() => {}}><MsgIcon name="video" size={15} /></StonePawButton>
            </div>
            <div className="msg-in mt-1 flex"><div className="msg-bubble text-[14px]">Coucou toi 🌙 <span className="msg-meta">21:05</span></div></div>
            <div className="msg-out mt-1.5 flex justify-end"><div className="msg-bubble text-[14px]">J'essaie mes couleurs ✨ <span className="msg-meta">21:06</span></div></div>
            <div className="mt-2.5 flex items-center gap-2">
              <span className="msg-field flex h-10 flex-1 items-center rounded-full px-4 text-[13px] text-text-muted">Message</span>
              <span className="msg-cta grid h-10 w-10 place-items-center rounded-full"><Icon name="mic" size={19} /></span>
            </div>
          </div>

          <section aria-labelledby="msg-count">
            <h3 id="msg-count" className="text-[13px] font-bold">Combien de couleurs ?</h3>
            <div className="mt-2 grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="msg-count">
              {COUNTS.map((c) => (
                <button
                  key={c.count}
                  type="button"
                  role="radio"
                  aria-checked={draft.count === c.count}
                  onClick={() => change(withCount(c.count))}
                  className={"msg-field msg-count rounded-[14px] px-2 pb-2 pt-2.5 text-center press " + (draft.count === c.count ? "msg-count--on" : "")}
                >
                  <span className="msg-colors msg-count-bar block" style={sampleStyle(withCount(c.count))} />
                  <b className="mt-1.5 block text-[14px]">{c.label}</b>
                  <span className="block text-[10.5px] text-text-muted">{c.hint}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-labelledby="msg-palettes">
            <h3 id="msg-palettes" className="text-[13px] font-bold">Palettes</h3>
            <div className="mt-2 grid grid-cols-4 gap-x-1.5 gap-y-3">
              {PALETTES.map((p) => (
                <button key={p.name} type="button" onClick={() => change(p.colors)} aria-pressed={palette === p} className="flex flex-col items-center gap-1.5 text-[11.5px] press">
                  <span className={"msg-colors msg-swatch " + (palette === p ? "msg-swatch--on" : "")} style={sampleStyle(p.colors)}>
                    {p.colors.count === 3 && <i className="msg-swatch-glow" />}
                  </span>
                  <span className={palette === p ? "font-bold" : "text-text-muted"}>{p.name}</span>
                </button>
              ))}
              <span className="flex flex-col items-center gap-1.5 text-[11.5px]">
                <span className={"msg-swatch msg-swatch--custom " + (palette ? "" : "msg-swatch--on")} aria-hidden="true" />
                <span className={palette ? "text-text-muted" : "font-bold"}>Sur mesure</span>
              </span>
            </div>
          </section>

          <section className="msg-field flex flex-col items-center gap-2 rounded-[18px] px-3 py-4" aria-label="Sur mesure">
            <ColorWheel tints={inUse(draft)} labels={labels} onChange={slide} />
            <p className="text-center text-[11px] text-text-muted">
              Fais glisser les cercles : le tour change la couleur, le centre l'adoucit.
              <br />
              Toujours sombre et vitré.
            </p>
          </section>

          <div className="flex gap-2.5">
            <button type="button" onClick={() => change(EMERALD)} disabled={sameColors(draft, EMERALD)} className="msg-field flex-1 rounded-[14px] py-3 text-sm font-semibold press disabled:opacity-50">
              Rétablir l'émeraude
            </button>
            <button type="button" onClick={() => void save()} disabled={!dirty || state.busy} className="msg-cta flex-1 rounded-[14px] py-3 text-sm font-bold press disabled:opacity-60">
              {state.busy ? "…" : "Enregistrer"}
            </button>
          </div>
          {state.text && <p role="status" className="-mt-1 text-center text-xs text-text-muted">{state.text}</p>}
        </div>
      </div>
    </>
  );
}
