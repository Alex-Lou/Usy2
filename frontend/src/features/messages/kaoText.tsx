import { lazy, Suspense, type ReactNode } from "react";

const KaoRich = lazy(() => import("./kaoRich"));

// Its code fetched as soon as the page has settled (not at the first text): the kaomoji live from
// the start, without the plain text showing first.
window.setTimeout(() => void import("./kaoRich").catch(() => {}), 800);

/**
 * (◕ᴗ◕) MemoCat's texts (posts, comments, moods, notes, profile, the bar's cat): each kaomoji alive
 * in its little capsule (styles/messages.css: .mc-kao), the rest drawn as before by `rest`
 * (mentions, links…). Still plain text: selected and copied as written. The kaomoji's code comes
 * after the page (not in its first load): until then, the text as before.
 */
export function withKao(text: string, rest: (s: string) => ReactNode = (s) => s): ReactNode {
  return (
    <Suspense fallback={rest(text)}>
      <KaoRich text={text} rest={rest} />
    </Suspense>
  );
}
