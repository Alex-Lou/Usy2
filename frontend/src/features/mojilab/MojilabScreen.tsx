import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useBackCloses } from "../../lib/useBackCloses";
import { CreationsTab } from "./CreationsTab";
import { blankSticker, DrawTab } from "./DrawTab";
import { toGif } from "./exportGif";
import { BACKGROUNDS, shareImage, toPng } from "./exportImage";
import { blankKao, KaoShown, KaoTab } from "./KaoTab";
import "./mojilab.css";
import type { KaoRecipe, Recipe, StickerRecipe } from "./render/recipe";
import { MarketTab } from "./MarketTab";
import { useMarket, type MarketItem } from "./market";
import { readDraft, writeDraft, type Draft, type DrawUi } from "./draft";
import { newId, useCreations, type Mine } from "./store";
import { StickerView } from "./StickerView";

type Tab = "kao" | "draw" | "mine" | "market";

/**
 * (⚗) Mojilab, inside MemoChat (opened from Options, over it; the back button goes back there):
 * the kaomoji workshop, the drawing workshop, « Mes créations ». What is made is kept on this phone
 * at once and sent to my account (store.ts). Loaded only when opened.
 */
export default function MojilabScreen({ userId, onBack, send }: {
  userId: number | undefined;
  onBack: () => void;
  /** (⚗) Sent into the conversation (then back there); {@code to}: who receives it. */
  send?: { to: string; onSend: (r: Recipe) => Promise<void> };
}) {
  const creations = useCreations(userId);
  // The work in progress comes back as it was left (draft.ts): an update reloads the app under it.
  const [kept] = useState(() => readDraft(userId));
  const [tab, setTab] = useState<Tab>(kept?.tab ?? "draw");
  const [kao, setKao] = useState<{ id: string | null; r: KaoRecipe }>(() => kept?.kao ?? { id: null, r: blankKao() });
  const [draw, setDraw] = useState<{ id: string | null; r: StickerRecipe }>(() => kept?.draw ?? { id: null, r: blankSticker() });
  const [open, setOpen] = useState<Mine | null>(kept?.sheet ?? null);
  const ui = useRef<DrawUi | undefined>(kept?.ui);
  const now = useRef<Omit<Draft, "at" | "open">>({ v: 1, tab, kao, draw, ui: ui.current, sheet: open });
  now.current = { v: 1, tab, kao, draw, ui: ui.current, sheet: open };
  const save = (open = true) => writeDraft(userId, { ...now.current, ui: ui.current, open, at: Date.now() }); // ui: told without a render
  const saveTimer = useRef(0);
  const saveSoon = () => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => save(), 400);
  };
  useEffect(saveSoon, [tab, kao, draw, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // Left for another app, or reloaded: written at once (the timer may never come).
    const flush = () => {
      window.clearTimeout(saveTimer.current);
      save();
    };
    const hidden = () => document.hidden && flush();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", flush);
      // Left (‹, the back button, sent): the work kept, not reopened by itself. A reload never comes here.
      window.clearTimeout(saveTimer.current);
      save(false);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const market = useMarket();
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
  /** Exported: a PNG, or an animated GIF (one still frame when the phone asks for less motion). */
  const exportNow = async (r: Recipe, bg: string | null, kind: "png" | "gif") => {
    try {
      const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      const blob = kind === "gif" ? await toGif(r, bg, still) : await toPng(r, bg);
      const how = await shareImage(blob);
      say(how === "saved" ? (kind === "gif" ? "GIF enregistré" : "Image enregistrée") : kind === "gif" ? "GIF prêt à partager" : "Image prête à partager");
    } catch (e) {
      console.warn("Mojilab : export raté", e);
      say(kind === "gif" ? "Le GIF n'a pas pu être fait" : "L'image n'a pas pu être faite");
    }
  };
  const sendNow = async (r: Recipe) => {
    if (!send) return;
    try {
      await send.onSend(r);
    } catch (e) {
      console.warn("Mojilab : envoi raté", e);
      say("Pas envoyé : réessaie");
    }
  };
  /** (⇄) Taken: the server's copy, among my creations at once. */
  const take = async (m: MarketItem) => {
    try {
      const c = await market.take(m.id);
      if (c.recipe) await creations.adopt(c.id, c.recipe);
      say("Ajouté à tes créations");
    } catch {
      say("Pas pris : réessaie");
    }
  };
  const withdraw = async (m: MarketItem) => {
    try {
      await market.withdraw(m.id);
      say("Retiré du marché");
    } catch {
      say("Pas retiré : réessaie");
    }
  };
  const depositNow = async (m: Mine) => {
    try {
      await market.deposit(m.id, m.recipe);
      say(send ? `Déposé au marché : ${send.to} pourra le prendre` : "Déposé au marché");
    } catch {
      say("Pas déposé : réessaie");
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
            onSay={say}
            busy={busy}
            onKeep={() => void keep(draw.id, draw.r, () => setDraw({ id: null, r: draw.r }))}
            onExport={() => setOpen({ id: draw.id ?? "", recipe: draw.r, at: Date.now(), pending: null })}
            ui={ui.current}
            onUi={(u) => {
              ui.current = u;
              saveSoon();
            }}
          />
        )}
        {tab === "mine" && <CreationsTab list={creations.list} onOpen={setOpen} />}
        {tab === "market" && <MarketTab market={market} onTake={take} onWithdraw={withdraw} />}
      </main>

      <nav className="mojilab-tabs" aria-label="Mojilab">
        {([["kao", "(◕ᴗ◕)", "Kaomoji"], ["draw", "✎", "Dessin"], ["mine", "▦", "Créations"], ["market", "⇄", "Marché"]] as [Tab, string, string][]).map(([id, glyph, name]) => (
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
          send={send ? { to: send.to, onSend: () => sendNow(open.recipe) } : undefined}
          onChange={() => change(open)}
          stall={(() => {
            const at = market.mineOf(open.id);
            return {
              deposited: !!at,
              onDeposit: () => depositNow(open),
              onWithdraw: () => (at ? withdraw(at) : Promise.resolve()),
            };
          })()}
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
function CreationSheet({ m, known, onClose, onExport, send, stall, onChange, onRemove }: {
  m: Mine;
  /** (⇄) This creation at the common market, or not. */
  stall: { deposited: boolean; onDeposit: () => Promise<void>; onWithdraw: () => Promise<void> };
  send?: { to: string; onSend: () => Promise<void> };
  known: boolean;
  onClose: () => void;
  onExport: (r: Recipe, bg: string | null, kind: "png" | "gif") => Promise<void>;
  onChange: () => void;
  onRemove: () => void;
}) {
  const [bg, setBg] = useState(BACKGROUNDS[0]);
  const [sure, setSure] = useState(false);
  const [round, setRound] = useState(0); // a touch on the preview plays it again
  const [making, setMaking] = useState<"png" | "gif" | "send" | "stall" | null>(null);
  const stallIt = async () => {
    if (making) return;
    setMaking("stall");
    await (stall.deposited ? stall.onWithdraw() : stall.onDeposit());
    setMaking(null);
  };
  const make = async (kind: "png" | "gif") => {
    if (making) return;
    setMaking(kind);
    await onExport(m.recipe, bg.colour, kind);
    setMaking(null);
  };
  const sendIt = async () => {
    if (making || !send) return;
    setMaking("send");
    await send.onSend();
    setMaking(null);
  };
  useBackCloses(true, onClose);
  return (
    <>
      <button type="button" className="mojilab-veil" aria-label="Fermer" onClick={onClose} />
      <div className="mojilab-sheet animate-fade-up" role="dialog" aria-label="Ta création">
        <div className={"mojilab-sheet-prev " + (bg.colour ? "" : "mojilab-checker")} style={bg.colour ? ({ background: bg.colour } as CSSProperties) : undefined}>
          {m.recipe.kind === "sticker" ? (
            <button type="button" onClick={() => setRound((r) => r + 1)} aria-label="Rejouer l'animation" className="block leading-none">
              <StickerView recipe={m.recipe} size={124} plays={3} replay={round} />
            </button>
          ) : (
            <KaoShown r={m.recipe} className="text-[30px]" />
          )}
        </div>
        {send && (
          <button type="button" onClick={() => void sendIt()} disabled={!!making} className="mojilab-btn mojilab-btn--main mb-3 w-full press disabled:opacity-60">
            {making === "send" ? "Envoi…" : `Envoyer à ${send.to}`}
          </button>
        )}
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
        </div>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={() => void make("png")} disabled={!!making} className="mojilab-btn press disabled:opacity-60">{making === "png" ? "Image…" : "Image PNG"}</button>
          <button type="button" onClick={() => void make("gif")} disabled={!!making} className="mojilab-btn mojilab-btn--main press disabled:opacity-60">{making === "gif" ? "GIF en cours…" : "GIF animé"}</button>
        </div>
        <p className="mt-1.5 text-[11px] text-text-muted">{bg.colour ? `Sur fond ${bg.name.toLowerCase()}.` : "Fond transparent : le bord lumineux est posé sur la nuit de MemoChat."}</p>
        {known && (
          <button type="button" onClick={() => void stallIt()} disabled={!!making} className="mojilab-btn mt-3 w-full press disabled:opacity-60">
            {making === "stall" ? "…" : stall.deposited ? "Au marché ✓ · Retirer" : "⇄ Déposer au marché"}
          </button>
        )}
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
