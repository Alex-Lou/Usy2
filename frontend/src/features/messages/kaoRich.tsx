import { Fragment, type ReactNode } from "react";
import { kaomojiSpans } from "./kaomoji";
import { loadAll, useCatalogueWhole } from "./kaomojiCatalogue";
import { Kao } from "./KaomojiDrawer";
import { liteOn } from "../../lib/lite";

/*
 * The big catalogue (every kaomoji MemoChat knows, files of the app itself, never the server's
 * database): asked once, a moment after the first text is drawn, while the phone is idle. Until it
 * is here, the common kaomoji already live; once here, the rare ones too (each text draws again).
 */
let asked = false;
function askCatalogue() {
  if (asked || liteOn()) return; // (🔋 saving the battery: not loaded for MemoCat's texts)
  asked = true;
  const go = () => void loadAll().catch(() => {});
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  window.setTimeout(() => (idle ? idle(go, { timeout: 3000 }) : go()), 1500);
}

/** (kaoText.tsx) Each kaomoji of the text alive in its capsule, the rest drawn by `rest`. */
export default function KaoRich({ text, rest }: { text: string; rest: (s: string) => ReactNode }) {
  useCatalogueWhole(); // (the catalogue come: read again)
  askCatalogue();
  const out: ReactNode[] = [];
  let last = 0;
  for (const [start, end] of kaomojiSpans(text)) {
    if (start > last) out.push(<Fragment key={`t${last}`}>{rest(text.slice(last, start))}</Fragment>);
    out.push(<Kao key={`k${start}`} k={text.slice(start, end)} className="mc-kao" />);
    last = end;
  }
  if (last < text.length) out.push(<Fragment key={`t${last}`}>{rest(text.slice(last))}</Fragment>);
  return <>{out}</>;
}
