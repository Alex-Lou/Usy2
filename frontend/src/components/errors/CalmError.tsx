import { useMemo, useState } from "react";
import { Button } from "../ui/Button";
import { NeonCat } from "../ui/NeonCat";
import { cameBackAfterRefresh, crashSignature, rememberRefresh, technicalReport } from "./report";

/** The title, one of these at random: a cat's way of saying something went wrong. */
const FIRST_TIME = [
  "Y a une moustache dans le pâté",
  "Le chat a marché sur le clavier",
  "Une pelote s'est emmêlée par ici",
  "Quelqu'un a renversé la gamelle",
  "Le chat s'est couché sur cette page",
];
/** The same crash right after « Rafraîchir ». */
const CAME_BACK = [
  "Toujours une moustache dans le pâté",
  "La pelote est encore emmêlée",
  "Le chat est retourné sur le clavier",
];

function pick(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * 🐾 Instead of a white screen or a raw error: calm words, « Rafraîchir » first (it is nearly always
 * enough), and the technical report folded underneath. The same crash again right after a
 * refresh: then it is told as a real bug, with the report to copy.
 * `full`: the whole screen (the app itself crashed); else in the page, the bars still there.
 */
export function CalmError({ error, componentStack, full }: { error: Error; componentStack: string; full: boolean }) {
  const signature = useMemo(() => crashSignature(error), [error]);
  const again = useMemo(() => cameBackAfterRefresh(signature), [signature]);
  const report = useMemo(() => technicalReport(error, componentStack), [error, componentStack]);
  const title = useMemo(() => pick(again ? CAME_BACK : FIRST_TIME), [again]);
  const [copied, setCopied] = useState(false);

  const refresh = () => {
    rememberRefresh(signature);
    window.location.reload();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
    } catch {
      /* no clipboard here: the report stays selectable */
    }
  };
  const copyButton = (
    <Button variant="surface" onClick={copy}>
      {copied ? "Rapport copié ✓" : "Copier le rapport"}
    </Button>
  );

  const card = (
    <div role="alert" className="card mx-auto flex w-full max-w-md flex-col items-center gap-3 p-6 text-center animate-fade-up">
      <NeonCat size={84} />
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="text-text-muted">
        {again
          ? "Même après un rafraîchissement : c'est sûrement un vrai bug. Le rapport ci-dessous aidera à le corriger."
          : "Rien n'est perdu. Un rafraîchissement suffit presque toujours."}
      </p>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        <Button onClick={refresh}>{again ? "Réessayer" : "Rafraîchir"}</Button>
        {again && copyButton}
        {!full && (
          <Button variant="ghost" onClick={() => window.location.assign("/")}>
            Revenir à l'accueil
          </Button>
        )}
      </div>
      <details className="mt-2 w-full text-left">
        <summary className="cursor-pointer text-center text-sm text-text-muted">Voir le rapport technique</summary>
        <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-token bg-surface-2 p-3 text-[11.5px] leading-snug">
          {report}
        </pre>
        {!again && <div className="mt-2 flex justify-center">{copyButton}</div>}
      </details>
    </div>
  );

  return full ? <div className="grid min-h-dvh place-items-center bg-bg p-4">{card}</div> : <div className="py-6">{card}</div>;
}
