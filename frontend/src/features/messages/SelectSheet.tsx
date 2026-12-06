import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { urls } from "../../components/rich/links";
import { Icon } from "../../components/ui/Icon";
import { LinkPill } from "./linkPills";

/**
 * « Sélectionner »: a message's text in a sheet, big and free to select like any text (a long press on
 * a word, then the handles, and the phone's own Copier / Partager), which a bubble cannot be (its long
 * press is the reactions). Its links under it, each with « Ouvrir » and « Copier le lien »; « Tout
 * copier » at the bottom. The text is plain here (no capsules, no pills): every character selectable.
 */
export function SelectSheet({ text, onClose }: { text: string; onClose: () => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  const links = [...new Map([...urls(text)].map((u) => [u.href, u])).values()];
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 1800);
    return () => window.clearTimeout(t);
  }, [copied]);
  const copy = (value: string, what: string) => {
    void navigator.clipboard
      ?.writeText(value)
      .then(() => setCopied(what))
      .catch(() => {});
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Sélectionner le texte"
        onClick={(e) => e.stopPropagation()}
        className="msg-sheet flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl pb-[env(safe-area-inset-bottom,0px)] shadow-lg animate-pop"
      >
        <header className="flex shrink-0 items-center gap-2 px-4 pb-1 pt-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold">Sélectionner</h2>
            <p className="text-[11.5px] text-text-muted">Appuie longtemps sur un mot, puis tire les poignées.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-9 w-9 shrink-0 place-items-center rounded-full press">
            <Icon name="x" size={18} />
          </button>
        </header>
        <div className="msg-select msg-field mx-3 my-2 min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words rounded-[16px] px-3.5 py-3 text-[16px] leading-relaxed">
          {text}
        </div>
        {links.length > 0 && (
          <ul className="mx-3 flex shrink-0 flex-col gap-1.5" aria-label="Les liens du message">
            {links.map((l) => (
              <li key={l.href} className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <LinkPill href={l.href} />
                </span>
                <button type="button" onClick={() => copy(l.href, l.href)} className="msg-field shrink-0 rounded-full px-3 py-1.5 text-[12.5px] font-semibold press">
                  {copied === l.href ? "Copié ✓" : "Copier le lien"}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex shrink-0 gap-2.5 px-3 pb-3 pt-2.5">
          <button type="button" onClick={() => copy(text, "all")} className="msg-cta flex flex-1 items-center justify-center gap-1.5 rounded-[14px] py-3 text-sm font-bold press">
            <Icon name={copied === "all" ? "check" : "copy"} size={16} />
            {copied === "all" ? "Copié" : "Tout copier"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
