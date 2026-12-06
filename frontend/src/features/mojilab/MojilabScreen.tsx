import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useBackCloses } from "../../lib/useBackCloses";
import { CreationsTab } from "./CreationsTab";
import { blankSticker, DrawTab } from "./DrawTab";
import { BACKGROUNDS, sharePng, toPng } from "./exportImage";
import { blankKao, KaoShown, KaoTab } from "./KaoTab";
import "./mojilab.css";
import type { KaoRecipe, Recipe, StickerRecipe } from "./render/recipe";
import { newId, useCreations, type Mine } from "./store";
import { StickerView } from "./StickerView";

type Tab = "kao" | "draw" | "mine";

/**
 * (⚗) Mojilab, inside MemoChat (opened from Options, over it; the back button goes back there):
 * the kaomoji workshop, the drawing workshop, « Mes créations ». What is made is kept on this phone
 * at once and sent to my account (store.ts). Loaded only when opened.
 */
export default function MojilabScreen({ userId, onBack }: { userId: number | undefined; onBack: () => void }) {
  const creations = useCreations(userId);
  const [tab, setTab] = useState<Tab>("draw");
  const [kao, setKao] = useState<{ id: string | null; r: KaoRecipe }>(() => ({ id: null, r: blankKao() }));
  const [draw, setDraw] = useState<{ id: string | null; r: StickerRecipe }>(() => ({ id: null, r: blankSticker() }));
  const [open, setOpen] = useState<Mine | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toastTimer = useRef(0);
  const say = (text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2000);
  };
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  /** Kept: a new one, or the one opened with « Modifier »; what follows is a new one again. */
  const keep = async (id: string | null, r: Recipe, done: () => void) => {
    setBusy(true);
    const name = id ?? newId();
    try {
      await creations.save(name, r);
      done();
      say(id ? "Modifiée dans tes créations" : "Gardée dans tes créations");
    } catch {
      say("Pas gardée : réessaie");
    } finally {
      setBusy(false);
    }
  };
  const exportNow = async (r: Recipe, bg: string | null) => {
    try {
      const how = await sharePng(await toPng(r, bg));
      say(how === "saved" ? "Image enregistrée" : "Image prête à partager");
    } catch {
      say("L'image n'a pas pu être faite");
    }
  };
  const change = (m: Mine) => {
    setOpen(null);
    if (m.recipe.kind === "kao") {
      setKao({ id: m.id, r: m.recipe });
      setTab("kao");
    } else {
      setDraw({ id: m.id, r: m.recipe });
      setTab("draw");
    }
  };

  return (
    <div className="mojilab flex h-full min-h-0 flex-col">
      <header className="msg-bar flex shrink-0 items-center gap-2 px-2 py-2">
        <button type="button" onClick={onBack} aria-label="Retour" className="grid h-10 w-10 place-items-center rounded-full text-[24px] press">‹</button>
        <span className="msg-opt-glyph grid h-8 w-8 place-items-center rounded-xl" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.5 3h5M10.5 3v5.5L5.2 17.6A2 2 0 0 0 7 20.6h10a2 2 0 0 0 1.8-3L13.5 8.5V3" />
            <path d="M7.6 14.5h8.8" />
          </svg>
        </span>
        <h1 className="flex-1 text-[15px] font-bold">Mojilab</h1>
        {(kao.id || draw.id) && tab !== "mine" && <span className="text-xs text-text-muted">modification</span>}
      </header>

      <main className="flex min-h-0 flex-1 flex-col pt-2">
        {tab === "kao" && <KaoTab recipe={kao.r} onChange={(r) => setKao((k) => ({ ...k, r }))} busy={busy} onKeep={() => void keep(kao.id, kao.r, () => setKao({ id: null, r: kao.r }))} />}
        {tab === "draw" && (
          <DrawTab
            recipe={draw.r}
            onChange={(r) => setDraw((d) => ({ ...d, r }))}
            onFresh={(r) => setDraw({ id: null, r })}
            busy={busy}
            onKeep={() => void keep(draw.id, draw.r, () => setDraw({ id: null, r: draw.r }))}
            onExport={() => setOpen({ id: draw.id ?? "", recipe: draw.r, at: Date.now(), pending: null })}
          />
        )}
        {tab === "mine" && <CreationsTab list={creations.list} onOpen={setOpen} />}
      </main>

      <nav className="mojilab-tabs" aria-label="Mojilab">
        {([["kao", "(◕ᴗ◕)", "Kaomoji"], ["draw", "✎", "Dessin"], ["mine", "▦", "Créations"]] as [Tab, string, string][]).map(([id, glyph, name]) => (
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)} className={tab === id ? "mojilab-tabs--on" : ""}>
            <b>{glyph}</b>
            {name}
          </button>
        ))}
      </nav>

      {open && (
        <CreationSheet
          m={open}
          known={creations.list.some((x) => x.id === open.id)}
          onClose={() => setOpen(null)}
          onExport={exportNow}
          onChange={() => change(open)}
          onRemove={() => {
            void creations.remove(open.id);
            setOpen(null);
            say("Supprimée");
          }}
        />
      )}
      {toast && <div className="mojilab-toast" role="status">{toast}</div>}
    </div>
  );
}

/** A creation's sheet: seen big, exported (its background chosen), changed, removed. */
function CreationSheet({ m, known, onClose, onExport, onChange, onRemove }: {
  m: Mine;
  known: boolean;
  onClose: () => void;
  onExport: (r: Recipe, bg: string | null) => void;
  onChange: () => void;
  onRemove: () => void;
}) {
  const [bg, setBg] = useState(BACKGROUNDS[0]);
  const [sure, setSure] = useState(false);
  useBackCloses(true, onClose);
  return (
    <>
      <button type="button" className="mojilab-veil" aria-label="Fermer" onClick={onClose} />
      <div className="mojilab-sheet animate-fade-up" role="dialog" aria-label="Ta création">
        <div className={"mojilab-sheet-prev " + (bg.colour ? "" : "mojilab-checker")} style={bg.colour ? ({ background: bg.colour } as CSSProperties) : undefined}>
          {m.recipe.kind === "sticker" ? <StickerView recipe={m.recipe} size={124} /> : <KaoShown r={m.recipe} className="text-[30px]" />}
        </div>
        <p className="mojilab-label !px-0">Exporter · fond</p>
        <div className="flex items-center gap-2">
          {BACKGROUNDS.map((b) => (
            <button
              key={b.id}
              type="button"
              aria-label={`Fond : ${b.name}`}
              aria-pressed={bg.id === b.id}
              title={b.name}
              onClick={() => setBg(b)}
              className={"mojilab-bg press " + (b.colour ? "" : "mojilab-checker ") + (bg.id === b.id ? "mojilab-bg--on" : "")}
              style={b.colour ? { background: b.colour } : undefined}
            />
          ))}
          <button type="button" onClick={() => onExport(m.recipe, bg.colour)} className="mojilab-btn mojilab-btn--main press ml-auto !h-10 !flex-none px-4">Image PNG</button>
        </div>
        <p className="mt-1.5 text-[11px] text-text-muted">Le GIF animé arrive bientôt.</p>
        {known && (
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={onChange} className="mojilab-btn press">✎ Modifier</button>
            {sure ? (
              <button type="button" onClick={onRemove} className="mojilab-btn mojilab-btn--danger press">Oui, supprimer</button>
            ) : (
              <button type="button" onClick={() => setSure(true)} className="mojilab-btn press">Supprimer</button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
