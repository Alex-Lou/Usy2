import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { PageHeader } from "../../components/ui/PageHeader";
import { useAuth } from "../auth/useAuth";
import type { BackgroundBase } from "../messages/messageBackground";
import { AppColorsPicker } from "../profile/AppColorsPicker";
import { useAppColors, type AppColors } from "../profile/appColors";
import { GlassSetting } from "../profile/GlassSetting";
import { NO_STYLE, sameStyle, tryCoupleStyle, useCoupleStyle, type CoupleStyle, type StylePattern } from "./coupleStyle";
import { BackgroundPicker, MaterialPicker, PatternPicker } from "./StyleParts";
import { Icon } from "../../components/ui/Icon";
import { SaveButton, useSaving } from "../../components/ui/SaveButton";

/**
 * Notre profil › Réglages communs › « Style de MemoCat »: MemoCat's colours and background for both
 * (see coupleStyle.ts). Whatever is tried shows at once on the whole app; « Enregistrer » keeps it
 * for both, leaving without it goes back to the saved one. The cards' glass stays each person's own.
 */
export function StylePage() {
  const { user } = useAuth();
  const { style: saved, save } = useCoupleStyle();
  const mine = useAppColors(user?.id).colors; // my own colours win on my screen
  const [draft, setDraft] = useState<CoupleStyle>(saved);
  const [state, setState] = useState<{ busy: boolean; text: string | null; ok?: boolean }>({ busy: false, text: null });
  const saving = useSaving();
  // The saved one may come from the server (or the other person) after the page opened: followed until something is tried.
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) setDraft(saved);
  }, [saved]);
  useEffect(() => tryCoupleStyle(draft), [draft]);
  useEffect(() => () => tryCoupleStyle(undefined), []); // left: the saved one again

  const change = (next: CoupleStyle) => {
    touched.current = true;
    setDraft(next);
    setState({ busy: false, text: null });
  };
  const base = draft.background?.base ?? null;
  const pattern = draft.background?.pattern ?? null;
  const withBackground = (b: BackgroundBase | null, p: StylePattern | null) => change({ ...draft, background: b || p ? { base: b, pattern: p } : null });
  const setColors = (colors: AppColors | null) => change({ ...draft, colors });
  const dirty = !sameStyle(draft, saved);
  async function submit() {
    setState({ busy: true, text: null });
    const ok = await saving.run(() => save(draft));
    if (ok) touched.current = false; // follow the saved copy again
    setState({ busy: false, text: null }); // the button says it: ✓, or red « Réessayer »
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 pb-10">
      <PageHeader title="Style de MemoCat" subtitle="Pour nous deux : on voit le même MemoCat. Ce que tu essaies s'affiche tout de suite." />

      <h2 className="-mb-1 mt-1 text-lg font-bold">Couleurs</h2>
      {mine && (
        <p className="-mt-2 text-xs text-text-muted">
          Tu as tes propres couleurs (<Link to="/profile/couleurs" className="text-primary underline">Mes couleurs</Link>) : sur ton écran, elles passent devant celles-ci.
        </p>
      )}
      <AppColorsPicker value={draft.colors} onChange={setColors} />

      <BackgroundPicker
        id="mc-bg"
        title={<h2 id="mc-bg" className="mt-1 text-lg font-bold">Fond</h2>}
        base={base}
        onBase={(b) => withBackground(b, pattern)}
        onError={(text) => setState({ busy: false, text })}
      />

      <PatternPicker id="mc-patterns" title={<h3 id="mc-patterns" className="text-sm font-bold">Motifs par-dessus</h3>} pattern={pattern} onPattern={(p) => withBackground(base, p)} />

      <MaterialPicker
        id="mc-material"
        title={
          <>
            <h2 id="mc-material" className="mt-1 text-lg font-bold">Matière</h2>
            <p className="-mt-1 text-xs text-text-muted">L'épaisseur des cartes, des boutons et des étiquettes : essaie, tout MemoCat change.</p>
          </>
        }
        material={draft.material}
        onMaterial={(material) => change({ ...draft, material })}
      />

      <GlassSetting />

      <div className="flex gap-2.5">
        <button type="button" onClick={() => change(NO_STYLE)} disabled={sameStyle(draft, NO_STYLE)} className="card press flex-1 rounded-token py-3 text-sm font-semibold disabled:opacity-50">
          Look d'origine
        </button>
        <SaveButton state={saving.state} onClick={() => void submit()} disabled={!dirty} label="Enregistrer pour nous deux" done="Enregistré pour nous deux" className="btn-brand press flex-1 rounded-token py-3 text-sm font-bold disabled:opacity-60" />
      </div>
      {state.text && (
        <p role="status" className="-mt-1 flex items-center justify-center gap-1 text-center text-xs text-text-muted">
          {state.ok && <Icon name="check" size={13} className="text-primary" />}
          {state.text}
        </p>
      )}
    </div>
  );
}
