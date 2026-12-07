import { useRef, useState, type ReactNode } from "react";
import { AssetImage } from "../../components/AssetImage";
import { uploadImage } from "../../lib/api/assets";
import { ColorWheel } from "../messages/ColorWheel";
import { START, type BackgroundBase } from "../messages/messageBackground";
import { MATERIALS, STYLE_PATTERNS, type StyleMaterial, type StylePattern } from "./coupleStyle";
import { Neon } from "../../components/ui/Neon";

/**
 * The tools of a MemoCat style, the same wherever one is chosen: Style de MemoCat for both, and a
 * profile's or « Notre profil »'s own look (profile/LookTools). Each one only says what was chosen.
 */

const BASES = [
  { kind: null, label: "Aucun" },
  { kind: "photo", label: "Photo" },
  { kind: "gradient", label: "Dégradé" },
  { kind: "plain", label: "Couleur unie" },
] as const;

/** The background's base: none, a photo (sent at once), a gradient or a plain colour, each with its wheel. */
export function BackgroundPicker({
  id,
  title,
  base,
  onBase,
  onError,
}: {
  id: string;
  /** Its heading (with `id`); none: the group is named « Fond ». */
  title?: ReactNode;
  base: BackgroundBase | null;
  onBase: (next: BackgroundBase | null) => void;
  /** A photo that could not be sent (null: cleared). */
  onError?: (text: string | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null);

  const pickKind = (kind: (typeof BASES)[number]["kind"]) => {
    if (kind === "photo") return photoInput.current?.click(); // chosen once a photo is picked
    if (kind === (base?.kind ?? null)) return;
    if (kind === null) onBase(null);
    else if (kind === "gradient") onBase({ kind, from: START.from, to: START.to });
    else onBase({ kind, color: START.plain });
  };
  async function choosePhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    onError?.(null);
    try {
      const asset = await uploadImage(file);
      onBase({ kind: "photo", assetId: asset.id });
    } catch {
      onError?.("La photo n'a pas pu être envoyée : réessaie.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <section aria-labelledby={title ? id : undefined} aria-label={title ? undefined : "Fond"} className="flex flex-col gap-3">
      {title}
      <div className="flex flex-wrap gap-x-2 gap-y-2.5" role="radiogroup" aria-labelledby={title ? id : undefined} aria-label={title ? undefined : "Fond"}>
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
          <ColorWheel tints={[base.from, base.to]} labels={["Haut", "Bas"]} onChange={(i, t) => onBase(i === 0 ? { ...base, from: t } : { ...base, to: t })} />
          <p className="text-center text-xs text-text-muted">Toujours sombre, pour que tout reste lisible.</p>
        </div>
      )}
      {base?.kind === "plain" && (
        <div className="card flex flex-col items-center gap-2 px-3 py-4">
          <ColorWheel tints={[base.color]} labels={["Fond"]} onChange={(_, t) => onBase({ ...base, color: t })} />
        </div>
      )}
    </section>
  );
}

/** The faint patterns over the background (the 14 of MemoChat, or none). */
export function PatternPicker({ id, title, pattern, onPattern }: { id: string; title?: ReactNode; pattern: StylePattern | null; onPattern: (next: StylePattern | null) => void }) {
  return (
    <section aria-labelledby={title ? id : undefined} aria-label={title ? undefined : "Motifs"} className="flex flex-col gap-2.5">
      {title}
      <div className="grid grid-cols-4 gap-x-2 gap-y-3" role="radiogroup" aria-labelledby={title ? id : undefined} aria-label={title ? undefined : "Motifs"}>
        {[{ id: null, label: "Aucun", mask: undefined, fresh: false }, ...STYLE_PATTERNS].map((p) => {
          const on = pattern === p.id;
          return (
            <button
              key={p.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPattern(p.id)}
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
  );
}

/** How thick and warm the cards are: Verre, Coussin, Galet, Cousu. */
export function MaterialPicker({ id, title, material, onMaterial }: { id: string; title?: ReactNode; material: StyleMaterial | null; onMaterial: (next: StyleMaterial | null) => void }) {
  return (
    <section aria-labelledby={title ? id : undefined} aria-label={title ? undefined : "Matière"} className="flex flex-col gap-2.5">
      {title}
      <div className="grid grid-cols-2 gap-x-2 gap-y-3" role="radiogroup" aria-labelledby={title ? id : undefined} aria-label={title ? undefined : "Matière"}>
        {MATERIALS.map((m) => {
          const on = material === m.id;
          return (
            <button
              key={m.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onMaterial(m.id)}
              className={"card press flex items-center gap-3 px-3 py-3 text-left " + (on ? "border-primary" : "")}
            >
              <Neon name={m.sign} size={32} />
              <span className="min-w-0">
                <b className={"block text-sm " + (on ? "text-primary" : "")}>{m.label}</b>
                <span className="block text-[11px] leading-tight text-text-muted">{m.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
