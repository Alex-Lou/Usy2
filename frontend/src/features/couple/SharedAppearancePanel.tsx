import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Icon } from "../../components/ui/Icon";
import { ApiError } from "../../lib/api/client";
import { FONT_GROUPS, FONTS, useFonts } from "../../lib/fonts";
import { READING_SIZES } from "../chat/reading";
import type { FontKey } from "../profile/types";
import { selectClass } from "../profile/widgets/WidgetEditor";
import { saveAppearance, setAppearance, useSharedAppearance, type Appearance } from "./appearance";

function FontChoice({ label, value, defaultLabel, onChange }: { label: string; value: FontKey | null; defaultLabel: string; onChange: (f: FontKey | null) => void }) {
  return (
    <label className="text-sm">
      <span className="mb-1 block text-text-muted">{label}</span>
      <select value={value ?? "app"} onChange={(e) => onChange(e.target.value === "app" ? null : (e.target.value as FontKey))} className={selectClass}>
        {FONT_GROUPS.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.keys.map((key) => (
              <option key={key} value={key}>
                {key === "app" ? defaultLabel : FONTS[key].label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/**
 * "Pour nous deux": the shared look of the app (fonts, default font of the
 * messages; its colours and background are on the « Style de MemoCat » page),
 * editable by both. Each person's own choices still win on their screens.
 */
export function SharedAppearancePanel() {
  const shared = useSharedAppearance();
  const [draft, setDraft] = useState<Appearance>(shared);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  // Follow the shared copy (e.g. the other person saved) unless I am editing.
  useEffect(() => {
    if (!dirty) setDraft(shared);
  }, [shared, dirty]);
  useFonts(draft.font, draft.headingFont, draft.chatFont);

  const edit = (patch: Partial<Appearance>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
    setMessage(null);
  };

  async function save() {
    setBusy(true);
    try {
      const saved = await saveAppearance(draft);
      setAppearance(saved);
      setDraft(saved);
      setDirty(false);
      setMessage({ ok: true, text: "Enregistré pour nous deux." });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiError ? e.message : "Enregistrement impossible." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card flex flex-col gap-4 border-primary/40 p-4" aria-label="Pour nous deux">
      <div>
        <h2 className="flex items-center gap-2 font-semibold"><Icon name="heart" size={18} /> Pour nous deux</h2>
        <p className="text-xs text-text-muted">
          L'apparence commune de l'app, que chacun de nous peut changer. Si l'un de nous choisit ses propres polices (« Toute l'app (pour moi) » dans Personnaliser › Fond de page › Texte sur son profil, ou « Aa » dans Messages), les siennes passent avant, rien que pour soi.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <FontChoice label="Police générale" value={draft.font} defaultLabel="Celle de l'app" onChange={(font) => edit({ font })} />
        <FontChoice label="Police des titres" value={draft.headingFont} defaultLabel="Comme la police générale" onChange={(headingFont) => edit({ headingFont })} />
      </div>

      <Link to="/profile/style" className="flex items-center gap-3 rounded-token border border-primary/50 bg-surface-2 px-3 py-3 press hover:border-primary">
        <Icon name="hearts" glass size={20} className="shrink-0 text-primary" />
        <span className="flex-1">
          <span className="block font-semibold">Style de MemoCat</span>
          <span className="block text-xs text-text-muted">Les couleurs, le fond et ses motifs, pour nous deux.</span>
        </span>
        <span className="text-text-muted" aria-hidden="true">→</span>
      </Link>

      <div className="grid gap-3 sm:grid-cols-2">
        <FontChoice label="Police des messages (par défaut)" value={draft.chatFont} defaultLabel="Celle de l'app" onChange={(chatFont) => edit({ chatFont })} />
        <div className="text-sm">
          <span className="mb-1 block text-text-muted">Taille des messages (par défaut)</span>
          <div className="grid grid-cols-4 gap-1" role="group" aria-label="Taille des messages">
            {READING_SIZES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => edit({ chatSize: s.id === "m" ? null : s.id })}
                aria-pressed={(draft.chatSize ?? "m") === s.id}
                title={s.label}
                className={"rounded-token border py-1.5 font-semibold press " + ((draft.chatSize ?? "m") === s.id ? "border-primary text-primary" : "border-border text-text-muted")}
                style={{ fontSize: s.px }}
              >
                A
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={!dirty || busy}>{busy ? "…" : "Enregistrer pour nous deux"}</Button>
        {dirty && (
          <Button type="button" variant="ghost" onClick={() => { setDraft(shared); setDirty(false); setMessage(null); }}>
            Annuler
          </Button>
        )}
        {message && <p role={message.ok ? "status" : "alert"} className={"text-sm " + (message.ok ? "text-text-muted" : "text-danger")}>{message.text}</p>}
      </div>
    </section>
  );
}
