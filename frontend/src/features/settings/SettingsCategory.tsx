import { useId, type ReactNode } from "react";
import { Icon, type IconName } from "../../components/ui/Icon";

/**
 * One category of « Réglages », like WuOS's: closed, its glyph, title and what is in it; open,
 * its settings below (the page keeps one open at a time).
 */
export function SettingsCategory({
  glyph,
  title,
  who,
  summary,
  open,
  onToggle,
  children,
}: {
  glyph: IconName;
  title: string;
  /** « pour moi » / « pour nous deux »: whose setting it is. */
  who?: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section className={"card overflow-hidden p-0 transition " + (open ? "border-2 border-primary" : "")}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="flex w-full items-center gap-3 px-4 py-3.5 text-left press"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary" aria-hidden="true">
          <Icon name={glyph} glass size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">
            {title}
            {who && (
              <span className="ml-1.5 whitespace-nowrap rounded-full border border-primary/50 px-1.5 align-[2px] text-[10.5px] font-bold text-primary">
                {who}
              </span>
            )}
          </span>
          <span className="block text-xs text-text-muted">{summary}</span>
        </span>
        <span className={"shrink-0 text-lg text-primary transition-transform " + (open ? "rotate-180" : "")} aria-hidden="true">▾</span>
      </button>
      {open && (
        <div id={id} className="flex flex-col gap-3 px-3 pb-3 animate-fade-up">
          {children}
        </div>
      )}
    </section>
  );
}
