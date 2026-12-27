import { canDraw, type KaoRecipe, type Recipe, type StickerRecipe } from "./render/recipe";
import type { Mine } from "./store";

/**
 * (⚗) Mojilab's work in progress, kept on this phone (per account) as it changes: what is being drawn
 * or made, the tab, the tool and the pane, the sheet left open. The app reloaded under it (new screens,
 * or Android closing it in the background) comes back exactly there: MemoChat opens Mojilab again by
 * itself when it was on the screen a short while before ({@link REOPEN_MS}). Left with ‹: not reopened,
 * the work still kept for next time.
 */
export interface DrawUi {
  tool: string;
  width: number;
  ink: string;
  pane: string;
  group: string;
  /** The brush: the material and colour of what is drawn next. */
  mat?: string;
  hue?: number;
}

export interface Draft {
  v: 1;
  tab: "kao" | "draw" | "mine" | "market";
  kao: { id: string | null; r: KaoRecipe };
  draw: { id: string | null; r: StickerRecipe };
  ui?: DrawUi;
  /** The sheet left open, if one was. */
  sheet: Mine | null;
  /** On the screen when last written (left with ‹: false). */
  open: boolean;
  at: number;
}

/** Reloaded within this long after Mojilab was last on the screen: it opens again by itself. */
const REOPEN_MS = 30 * 60_000;

const key = (userId: number) => `memochat.mojilab.draft.${userId}`;

const isKao = (r: unknown): r is KaoRecipe => !!r && typeof r === "object" && (r as Recipe).kind === "kao" && canDraw(r as Recipe) && typeof (r as KaoRecipe).text === "string";
const isSticker = (r: unknown): r is StickerRecipe => !!r && typeof r === "object" && (r as Recipe).kind === "sticker" && canDraw(r as Recipe) && Array.isArray((r as StickerRecipe).items);

/** The kept work, or null (none, unreadable, or from another version: then started afresh). */
export function readDraft(userId: number | undefined): Draft | null {
  if (!userId) return null;
  try {
    const d = JSON.parse(localStorage.getItem(key(userId)) ?? "null") as Draft | null;
    if (!d || d.v !== 1 || !["kao", "draw", "mine", "market"].includes(d.tab) || !isKao(d.kao?.r) || !isSticker(d.draw?.r)) return null;
    const sheet = d.sheet && (isKao(d.sheet.recipe) || isSticker(d.sheet.recipe)) ? d.sheet : null;
    return { ...d, sheet };
  } catch {
    return null;
  }
}

export function writeDraft(userId: number | undefined, d: Draft): void {
  if (!userId) return;
  try {
    localStorage.setItem(key(userId), JSON.stringify(d));
  } catch {
    /* full or private mode: the work is not kept over a reload, nothing else lost */
  }
}

/** Mojilab was on the screen a short while before this reload: open it again. */
export function shouldReopen(userId: number | undefined): boolean {
  const d = readDraft(userId);
  return !!d && d.open && Date.now() - d.at < REOPEN_MS;
}
