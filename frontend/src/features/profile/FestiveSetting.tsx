import { useState } from "react";
import { ApiError } from "../../lib/api/client";
import { saveFestive, useFestive, type Festive } from "../festive/festive";

/** A switch, as the other settings draw it. */
function Switch({ on, label, onClick, disabled, small }: { on: boolean; label: string; onClick: () => void; disabled: boolean; small?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={(small ? "h-6 w-10 " : "h-7 w-12 ") + "relative shrink-0 rounded-full border transition press disabled:opacity-50 " + (on ? "border-primary btn-brand" : "border-border bg-surface-2")}
    >
      <span
        className={"absolute top-0.5 rounded-full bg-white shadow transition-all " + (on ? (small ? "left-[1.15rem]" : "left-[1.45rem]") : "left-0.5")}
        style={{ width: small ? 18 : 22, height: small ? 18 : 22 }}
      />
    </button>
  );
}

const TOUCHES: { key: "snow" | "lights" | "colors"; label: string; hint: string }[] = [
  { key: "snow", label: "Neige qui tombe", hint: "immobile en économie de batterie" },
  { key: "lights", label: "Guirlande lumineuse", hint: "en haut de l'écran" },
  { key: "colors", label: "Couleurs de Noël", hint: "rouge, vert sapin et or" },
];

/**
 * 🎄 « Ambiance de Noël », for account n°1 alone (anyone else: the server answers « not found »):
 * on, MemoCat and MemoChat dress for Christmas on both phones at once; off, they are back as they
 * were for both. Nothing else is changed: each person's colours and MemoCat's style stay.
 */
export function FestiveSetting() {
  const shown = useFestive();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(next: Festive) {
    setBusy(true);
    setError(null);
    try {
      await saveFestive(next);
    } catch (err) {
      setError(err instanceof ApiError && err.status !== 404 ? err.message : "Impossible pour l'instant. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-text-muted">
        Allumée, MemoCat et MemoChat se mettent à Noël chez vous deux, tout de suite. Éteinte, tout redevient comme avant chez vous deux. Rien n'est supprimé : vos couleurs et le Style de MemoCat restent.
      </p>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2 px-3 py-2">
        <span className="text-sm font-medium">{shown.christmas ? "Allumée" : "Éteinte"}</span>
        <Switch on={shown.christmas} label="Ambiance de Noël" disabled={busy} onClick={() => void change({ ...shown, christmas: !shown.christmas })} />
      </div>
      {shown.christmas && (
        <div className="space-y-1">
          {TOUCHES.map((t) => (
            <div key={t.key} className="flex min-h-11 items-center justify-between gap-3 px-3">
              <span className="flex flex-col">
                <span className="text-sm">{t.label}</span>
                <span className="text-xs text-text-muted">{t.hint}</span>
              </span>
              <Switch small on={shown[t.key]} label={t.label} disabled={busy} onClick={() => void change({ ...shown, [t.key]: !shown[t.key] })} />
            </div>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
