import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AssetImage } from "../../components/AssetImage";
import { PageHeader } from "../../components/ui/PageHeader";
import { uploadImage } from "../../lib/api/assets";
import { useAuth } from "../auth/useAuth";
import { ColorWheel } from "../messages/ColorWheel";
import { START, type BackgroundBase } from "../messages/messageBackground";
import { AppColorsPicker } from "../profile/AppColorsPicker";
import { useAppColors, type AppColors } from "../profile/appColors";
import { GlassSetting } from "../profile/GlassSetting";
import { MATERIALS, NO_STYLE, sameStyle, STYLE_PATTERNS, tryCoupleStyle, useCoupleStyle, type CoupleStyle, type StylePattern } from "./coupleStyle";
import { Icon } from "../../components/ui/Icon";

const BASES = [
  { kind: null, label: "Aucun" },
  { kind: "photo", label: "Photo" },
  { kind: "gradient", label: "Dégradé" },
  { kind: "plain", label: "Couleur unie" },
] as const;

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
  const [uploading, setUploading] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);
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
  const pickKind = (kind: (typeof BASES)[number]["kind"]) => {
    if (kind === "photo") return photoInput.current?.click(); // chosen once a photo is picked
    if (kind === (base?.kind ?? null)) return;
    if (kind === null) withBackground(null, pattern);
    else if (kind === "gradient") withBackground({ kind, from: START.from, to: START.to }, pattern);
    else withBackground({ kind, color: START.plain }, pattern);
  };
  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setState({ busy: false, text: null });
    try {
      const asset = await uploadImage(file);
      withBackground({ kind: "photo", assetId: asset.id }, pattern);
    } catch {
      setState({ busy: false, text: "La photo n'a pas pu être envoyée : réessaie." });
    } finally {
      setUploading(false);
    }
  }

  const dirty = !sameStyle(draft, saved);
  async function submit() {
    setState({ busy: true, text: null });
    try {
      await save(draft);
      touched.current = false; // follow the saved copy again
      setState({ busy: false, text: "Enregistré pour vous deux.", ok: true });
    } catch {
      setState({ busy: false, text: "Pas enregistré : réessaie." });
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4 pb-10">
      <PageHeader title="Style de MemoCat" subtitle="Pour vous deux : vous voyez le même MemoCat. Ce que tu essaies s'affiche tout de suite." />

      {/* The page itself shows it; this card, what the colours change. */}
      <section className="card flex flex-col gap-3 p-4" aria-hidden="true">
        <span className="font-display text-2xl font-bold text-grad">MemoCat</span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="btn-brand rounded-token px-4 py-2 text-sm font-semibold">Publier</span>
          <span className="chip border-primary text-sm font-semibold text-primary">Nous deux</span>
          <span className="text-sm text-primary underline">un lien</span>
        </div>
      </section>

      <h2 className="-mb-1 mt-1 text-lg font-bold">Couleurs</h2>
      {mine && (
        <p className="-mt-2 text-xs text-text-muted">
          Tu as tes propres couleurs (<Link to="/profile/couleurs" className="text-primary underline">Mes couleurs</Link>) : sur ton écran, elles passent devant celles-ci.
        </p>
      )}
      <AppColorsPicker value={draft.colors} onChange={setColors} />

      <section aria-labelledby="mc-bg" className="flex flex-col gap-2.5">
        <h2 id="mc-bg" className="mt-1 text-lg font-bold">Fond</h2>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-labelledby="mc-bg">
          {BASES.map((k) => {
            const on = (base?.kind ?? null) === k.kind;
            return (
              <button
                key={k.label}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => pickKind(k.kind)}
                disabled={uploading}
                className={"chip press text-sm font-semibold " + (on ? "border-primary text-primary" : "text-text-muted hover:border-primary/50")}
              >
                {k.kind === "photo" && uploading ? "Envoi…" : k.label}
              </button>
            );
          })}
        </div>
        <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => { void choosePhoto(e.target.files?.[0]); e.target.value = ""; }} />
        {base?.kind === "photo" && (
          <div className="card flex items-center gap-3 p-2.5">
            <AssetImage assetId={base.assetId} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <p className="min-w-0 flex-1 text-xs text-text-muted">Assombrie et un peu floue, pour que tout reste lisible.</p>
            <button type="button" onClick={() => photoInput.current?.click()} disabled={uploading} className="btn-brand press shrink-0 rounded-full px-3 py-1.5 text-xs font-bold">
              Changer
            </button>
          </div>
        )}
        {base?.kind === "gradient" && (
          <div className="card flex flex-col items-center gap-2 px-3 py-4">
            <ColorWheel tints={[base.from, base.to]} labels={["Haut", "Bas"]} onChange={(i, t) => withBackground(i === 0 ? { ...base, from: t } : { ...base, to: t }, pattern)} />
            <p className="text-center text-xs text-text-muted">Toujours sombre, pour que tout reste lisible.</p>
          </div>
        )}
        {base?.kind === "plain" && (
          <div className="card flex flex-col items-center gap-2 px-3 py-4">
            <ColorWheel tints={[base.color]} labels={["Fond"]} onChange={(_, t) => withBackground({ ...base, color: t }, pattern)} />
          </div>
        )}
      </section>

      <section aria-labelledby="mc-patterns" className="flex flex-col gap-2">
        <h3 id="mc-patterns" className="text-sm font-bold">Motifs par-dessus</h3>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-labelledby="mc-patterns">
          {[{ id: null, label: "Aucun", mask: undefined, fresh: false }, ...STYLE_PATTERNS].map((p) => {
            const on = pattern === p.id;
            return (
              <button
                key={p.label}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => withBackground(base, p.id)}
                className={"card mc-pattern-tile press flex h-[4.5rem] items-end justify-center rounded-2xl pb-1.5 text-xs font-semibold " + (on ? "border-primary text-primary" : "")}
              >
                {p.mask && <i style={{ maskImage: p.mask, WebkitMaskImage: p.mask }} aria-hidden="true" />}
                {p.fresh && <span className="btn-brand absolute right-1 top-1 rounded-full px-1.5 py-px text-[9px] font-bold">nouveau</span>}
                {p.label}
              </button>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="mc-material" className="flex flex-col gap-2">
        <h2 id="mc-material" className="mt-1 text-lg font-bold">Matière</h2>
        <p className="-mt-1 text-xs text-text-muted">L'épaisseur des cartes, des boutons et des étiquettes : essaie, tout MemoCat change.</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="mc-material">
          {MATERIALS.map((m) => {
            const on = draft.material === m.id;
            return (
              <button
                key={m.label}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => change({ ...draft, material: m.id })}
                className={"card press flex items-center gap-3 px-3 py-3 text-left " + (on ? "border-primary" : "")}
              >
                <span className="mc-emoji text-2xl" aria-hidden="true">{m.emoji}</span>
                <span className="min-w-0">
                  <b className={"block text-sm " + (on ? "text-primary" : "")}>{m.label}</b>
                  <span className="block text-[11px] leading-tight text-text-muted">{m.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <GlassSetting />

      <div className="flex gap-2.5">
        <button type="button" onClick={() => change(NO_STYLE)} disabled={sameStyle(draft, NO_STYLE)} className="card press flex-1 rounded-token py-3 text-sm font-semibold disabled:opacity-50">
          Look d'origine
        </button>
        <button type="button" onClick={() => void submit()} disabled={!dirty || state.busy} className="btn-brand press flex-1 rounded-token py-3 text-sm font-bold disabled:opacity-60">
          {state.busy ? "…" : "Enregistrer pour nous deux"}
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
