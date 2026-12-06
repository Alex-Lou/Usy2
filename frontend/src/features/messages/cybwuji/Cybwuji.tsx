import { useEffect, useRef } from "react";
import type { Gesture, Who } from "./codes";

type Draw = typeof import("./draw");
let drawing: Promise<Draw> | null = null;
/** The drawings and gestures, fetched once, the first time a Cybwuji is shown. */
export const loadCybwuji = (): Promise<Draw> => (drawing ??= import("./draw"));

/* Seen or not (one watcher for all): alive and playing only on the screen. */
const seenBy = new WeakMap<Element, (seen: boolean) => void>();
let watcher: IntersectionObserver | null = null;
function watch(el: Element, on: (seen: boolean) => void): () => void {
  if (typeof IntersectionObserver === "undefined") {
    on(true);
    return () => {};
  }
  watcher ??= new IntersectionObserver((es) => es.forEach((e) => seenBy.get(e.target)?.(e.isIntersecting)), { rootMargin: "40px" });
  seenBy.set(el, on);
  watcher.observe(el);
  return () => {
    watcher?.unobserve(el);
    seenBy.delete(el);
  };
}

/** One gesture played at a time in the whole app (a conversation full of them never plays them all). */
let playing = 0;

/**
 * One Cybwuji, drawn once its drawings are here (an empty round until then). {@code gesture}: its
 * face for it, still. {@code plays}: that many times its gesture, the first time it is seen (if no
 * other is playing), then still. {@code live}: its idle life (breathing, blinking) while seen.
 * {@code theme}: in MemoChat's accent instead of its own colour. {@code replay}: each new value plays
 * its gesture again, {@code plays} times (a touch on a sticker: asked, so even if another plays).
 * Hidden from screen readers: what holds it says its name.
 */
export function CybwujiFace({ who, gesture, size, plays = 0, live = false, theme = false, replay = 0, frame, className = "" }: {
  who: Who;
  /** « head »: its face big (our emojis); « mark »: its head alone (a reaction under a message). Whole by default. */
  frame?: "head" | "mark";
  gesture?: Gesture;
  size: number;
  plays?: number;
  live?: boolean;
  theme?: boolean;
  replay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const liveRef = useRef(live);
  liveRef.current = live;
  const seen = useRef(false);
  const drawn = useRef<Draw | null>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let alive = true;
    let played = false;
    let draw: Draw | null = null;
    const go = async () => {
      if (!draw || played || !plays || !gesture || !seen.current || playing) return;
      played = true;
      playing++;
      try {
        for (let i = 0; i < plays && alive; i++) await draw.play(host, gesture);
      } finally {
        playing--;
        if (alive) draw.pose(host, gesture);
      }
    };
    const stop = watch(host, (s) => {
      seen.current = s;
      host.toggleAttribute("data-live", s && liveRef.current);
      void go();
    });
    loadCybwuji()
      .then((d) => {
        if (!alive) return;
        draw = d;
        drawn.current = d;
        d.mount(host, who, gesture, frame);
        void go();
      })
      .catch(() => {}); // not fetched (offline): the round stays empty, nothing else breaks
    return () => {
      alive = false;
      drawn.current = null;
      stop();
    };
  }, [who, gesture, plays, frame]);

  useEffect(() => {
    const host = ref.current;
    const d = drawn.current;
    if (!replay || !host || !d || !gesture) return;
    let alive = true;
    playing++;
    void (async () => {
      try {
        for (let i = 0; i < Math.max(1, plays) && alive; i++) await d.play(host, gesture);
      } finally {
        playing--;
        if (alive) d.pose(host, gesture);
      }
    })();
    return () => {
      alive = false;
    };
  }, [replay]); // (only a new touch plays again)

  useEffect(() => {
    ref.current?.toggleAttribute("data-live", live && seen.current);
  }, [live]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`cyb-host${theme ? " cyb-host--theme" : ""} ${className}`}
      style={{ ["--s" as string]: `${size}px`, width: size, height: size }}
    />
  );
}
