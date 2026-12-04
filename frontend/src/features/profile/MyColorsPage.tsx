import { useEffect, useRef, useState } from "react";
import { PageHeader } from "../../components/ui/PageHeader";
import { useAuth } from "../auth/useAuth";
import { sameColors, tryAppColors, useAppColors, type AppColors } from "./appColors";
import { AppColorsPicker } from "./AppColorsPicker";
import { Icon } from "../../components/ui/Icon";

/**
 * « Mes couleurs » (menu of my avatar): my own MemoCat colours, like MemoChat's Options › Couleurs.
 * Whatever is tried shows at once on the whole app; « Enregistrer » keeps it on my account,
 * leaving without it goes back to the saved ones. They win over the shared accent.
 */
export function MyColorsPage() {
  const { user } = useAuth();
  const { colors: saved, save } = useAppColors(user?.id);
  const [draft, setDraft] = useState<AppColors | null>(saved);
  const [state, setState] = useState<{ busy: boolean; text: string | null; ok?: boolean }>({ busy: false, text: null });
  // The saved ones may come from the server after the page opened: followed until something is tried.
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) setDraft(saved);
  }, [saved]);
  useEffect(() => tryAppColors(draft), [draft]);
  useEffect(() => () => tryAppColors(undefined), []); // left: my saved colours again

  const change = (next: AppColors | null) => {
    touched.current = true;
    setDraft(next);
    setState({ busy: false, text: null });
  };
  const dirty = !sameColors(draft, saved);

  async function submit() {
    setState({ busy: true, text: null });
    try {
      await save(draft);
      setState({ busy: false, text: "Enregistré, sur tous tes appareils.", ok: true });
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

      <AppColorsPicker value={draft} onChange={change} />

      <div className="flex gap-2.5">
        <button type="button" onClick={() => change(null)} disabled={draft === null} className="card press flex-1 rounded-token py-3 text-sm font-semibold disabled:opacity-50">
          Turquoise d'origine
        </button>
        <button type="button" onClick={() => void submit()} disabled={!dirty || state.busy} className="btn-brand press flex-1 rounded-token py-3 text-sm font-bold disabled:opacity-60">
          {state.busy ? "…" : "Enregistrer"}
        </button>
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
