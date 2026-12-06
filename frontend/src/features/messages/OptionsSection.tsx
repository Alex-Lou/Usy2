import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "../../components/ui/Icon";

/**
 * One section of MemoChat's Options (like MemoCat's « Réglages », in MemoChat's glass): closed, its
 * glyph, its title, whose it is and what is chosen; open, its settings below. The page keeps one open
 * at a time, all closed on arriving: the open one has the whole screen (brought up to the top).
 * Its settings are drawn only while it is open.
 */
export function OptionsSection({
  glyph,
  title,
  who,
  summary,
  open,
  onToggle,
  children,
}: {
  glyph: ReactNode;
  title: string;
  /** « pour moi », « ce téléphone », « pour nous deux »: whose setting it is. */
  who?: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const head = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => head.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    return () => cancelAnimationFrame(raf);
  }, [open]);
  return (
    <section className={"msg-field msg-opt overflow-hidden rounded-[18px] " + (open ? "msg-opt--on" : "")}>
      <button
        ref={head}
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={id}
        className="msg-opt-head flex w-full items-center gap-3 px-3.5 py-3 text-left press"
      >
        <span className="msg-opt-glyph grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[11px] font-extrabold" aria-hidden="true">
          {glyph}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14.5px] font-bold">
            {title}
            {who && <span className="msg-opt-who ml-1.5 whitespace-nowrap rounded-full px-1.5 align-[2px] text-[10px] font-extrabold">{who}</span>}
          </span>
          <span className="block truncate text-xs text-text-muted">{summary}</span>
        </span>
        <Icon name="chevronDown" size={18} className={"shrink-0 text-primary transition-transform duration-300 " + (open ? "rotate-180" : "")} />
      </button>
      {open && (
        <div id={id} className="flex flex-col gap-4 px-3.5 pb-4 pt-1 animate-fade-up">
          {children}
        </div>
      )}
    </section>
  );
}

/**
 * A category of sections (Apparence, Expression…), folded too: closed, its name and what is in it;
 * open, its sections below (still one open at a time). The page keeps one category open at a time,
 * all closed on arriving.
 */
export function OptionsGroup({ title, summary, open, onToggle, children }: {
  title: string;
  /** What is in it (« Couleurs · Fond · Scène… »), or what waits to be kept. */
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={id} className="mx-1 mt-2 flex items-center gap-2 py-1.5 text-left press">
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-extrabold uppercase tracking-[0.09em] text-text-muted">{title}</span>
          {!open && <span className="block truncate text-xs text-text-muted opacity-80">{summary}</span>}
        </span>
        <Icon name="chevronDown" size={16} className={"shrink-0 text-text-muted transition-transform duration-300 " + (open ? "rotate-180" : "")} />
      </button>
      {open && (
        <div id={id} className="flex flex-col gap-2 animate-fade-up">
          {children}
        </div>
      )}
    </div>
  );
}
