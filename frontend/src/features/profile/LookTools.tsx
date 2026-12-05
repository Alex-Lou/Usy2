import { useState } from "react";
import { Icon } from "../../components/ui/Icon";
import { useCoupleStyle, type CoupleStyle } from "../couple/coupleStyle";
import { BackgroundPicker, MaterialPicker, PatternPicker } from "../couple/StyleParts";
import { fetchMyMessageBackground } from "../messages/messageBackground";
import { fetchMyMessageColors } from "../messages/messageColors";
import { AppColorsPicker } from "./AppColorsPicker";
import type { AppColors } from "./appColors";
import { isEmptyLook } from "./LookScope";

type Tab = "couleurs" | "fond" | "motifs" | "matiere";
const TABS: { id: Tab; label: string }[] = [
  { id: "couleurs", label: "Couleurs" },
  { id: "fond", label: "Fond" },
  { id: "motifs", label: "Motifs" },
  { id: "matiere", label: "Matière" },
];

/**
 * 🎨 The tools of Style de MemoCat for a profile's own look, or « Notre profil »'s (`forTwo`): take
 * a look at once (MemoCat's for both, or my MemoChat's: its colours, background and patterns; after
 * that each lives its own life), then its colours (and how light), background, patterns, material.
 */
export function LookTools({ value, onChange, forTwo = false }: { value: CoupleStyle; onChange: (next: CoupleStyle) => void; forTwo?: boolean }) {
  const { style: memocat } = useCoupleStyle();
  const [tab, setTab] = useState<Tab>("couleurs");
  const [taken, setTaken] = useState<{ from: "memocat" | "memochat"; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const base = value.background?.base ?? null;
  const pattern = value.background?.pattern ?? null;
  const change = (next: CoupleStyle) => {
    setTaken(null);
    setError(null);
    onChange(next);
  };

  function takeMemoCat() {
    onChange(memocat);
    setTaken({ from: "memocat", text: "Le style de MemoCat est repris." });
  }
  async function takeMemoChat() {
    setError(null);
    try {
      const [colors, background] = await Promise.all([fetchMyMessageColors(), fetchMyMessageBackground()]);
      // MemoChat's stone, glass and glow are MemoCat's accent, tint and glint; its clarity is its own (not taken).
      const appColors: AppColors = { count: colors.count, accent: colors.stone, tint: colors.glass, glint: colors.glow };
      onChange({ ...value, colors: appColors, background: background && (background.base || background.pattern) ? background : null });
      setTaken({ from: "memochat", text: "Ton look MemoChat est repris : couleurs, fond et motifs." });
    } catch {
      setError("Ton look MemoChat n'a pas pu être lu : réessaie.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="look-take" className="flex flex-col gap-2.5">
        <h3 id="look-take" className="text-xs font-semibold text-text-muted">Reprendre un look</h3>
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={takeMemoCat} className={"card press flex items-center gap-2 px-3 py-2.5 text-left " + (taken?.from === "memocat" ? "border-primary" : "")}>
            <Icon name="palette" glass size={18} className="shrink-0 text-primary" />
            <span className="min-w-0 text-sm font-semibold leading-tight">
              Style de MemoCat
              <span className="block text-[11px] font-normal text-text-muted">{forTwo ? "celui de nous deux" : "celui de l'app"}</span>
            </span>
          </button>
          <button type="button" onClick={() => void takeMemoChat()} className={"card press flex items-center gap-2 px-3 py-2.5 text-left " + (taken?.from === "memochat" ? "border-primary" : "")}>
            <Icon name="chat" glass size={18} className="shrink-0 text-primary" />
            <span className="min-w-0 text-sm font-semibold leading-tight">
              Mon look MemoChat
              <span className="block text-[11px] font-normal text-text-muted">couleurs, fond, motifs</span>
            </span>
          </button>
        </div>
        {taken && (
          <p role="status" className="flex items-center gap-1 text-xs text-text-muted">
            <Icon name="check" size={13} className="text-primary" /> {taken.text}
          </p>
        )}
        {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      </section>

      <div role="tablist" aria-label="Le look" className="grid grid-cols-4 gap-1 rounded-full border border-border bg-bg-2 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={"rounded-full py-1.5 text-xs font-semibold press " + (tab === t.id ? "btn-brand" : "text-text-muted")}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label} className="flex flex-col gap-5">
        {tab === "couleurs" && <AppColorsPicker value={value.colors} onChange={(colors) => change({ ...value, colors })} />}
        {tab === "fond" && (
          <BackgroundPicker id="look-bg" base={base} onBase={(b) => change({ ...value, background: b || pattern ? { base: b, pattern } : null })} onError={setError} />
        )}
        {tab === "motifs" && <PatternPicker id="look-patterns" pattern={pattern} onPattern={(p) => change({ ...value, background: base || p ? { base, pattern: p } : null })} />}
        {tab === "matiere" && (
          <>
            <MaterialPicker id="look-material" material={value.material} onMaterial={(material) => change({ ...value, material })} />
            <p className="text-xs text-text-muted">L'épaisseur des blocs de {forTwo ? "notre espace" : "ta page"}.</p>
          </>
        )}
      </div>

      {!isEmptyLook(value) && (
        <button type="button" onClick={() => change({ colors: null, background: null, material: null })} className="self-start text-xs font-semibold text-text-muted underline press">
          Retirer ce look
        </button>
      )}
    </div>
  );
}
