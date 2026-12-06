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
 * {@code head}: its head alone. {@code theme}: in MemoChat's accent instead of its own colour. {@code replay}: each new value plays
 * its gesture again, {@code plays} times (a touch on a sticker, a tile's turn in the drawer: asked, so
 * even if another plays; never off the screen).
 * Hidden from screen readers: what holds it says its name.
 */
export function CybwujiFace({ who, gesture, size, plays = 0, live = false, theme = false, replay = 0, head = false, className = "" }: {
  who: Who;
  gesture?: Gesture;
  size: number;
  plays?: number;
  live?: boolean;
  theme?: boolean;
  replay?: number;
  /** Its head alone (a mark under a message). */
  head?: boolean;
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
      draw?.liven(host); // (its idle life on the shared clock, 30 i/s)
      void go();
    });
    loadCybwuji()
      .then((d) => {
        if (!alive) return;
        draw = d;
        drawn.current = d;
        d.mount(host, who, gesture, head);
        void go();
      })
      .catch(() => {}); // not fetched (offline): the round stays empty, nothing else breaks
    return () => {
      alive = false;
      drawn.current = null;
      stop();
    };
  }, [who, gesture, plays, head]);

  useEffect(() => {
    const host = ref.current;
    const d = drawn.current;
    if (!replay || !host || !d || !gesture || !seen.current) return; // (only on the screen)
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
    const host = ref.current;
    if (!host) return;
    host.toggleAttribute("data-live", live && seen.current);
    drawn.current?.liven(host);
  }, [live]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`cyb-host${theme ? " cyb-host--theme" : ""}${head ? " cyb-host--head" : ""} ${className}`}
      style={{ ["--s" as string]: `${size}px`, width: size, height: size }}
    />
  );
}
