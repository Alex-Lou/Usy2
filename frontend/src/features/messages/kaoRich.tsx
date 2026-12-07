import { Fragment, type ReactNode } from "react";
import { kaomojiSpans } from "./kaomoji";
import { Kao } from "./KaomojiDrawer";

/** (kaoText.tsx) Each kaomoji of the text alive in its capsule, the rest drawn by `rest`. */
export default function KaoRich({ text, rest }: { text: string; rest: (s: string) => ReactNode }) {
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
