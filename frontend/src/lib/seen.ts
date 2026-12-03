/**
 * Calls {@code onSeen} once the element has really been on screen: half of it (or half the screen,
 * for a tall one) for a moment, the app in front. A quick fling past it does not count.
 * @return stops watching
 */
export function watchSeen(el: Element, onSeen: () => void, dwellMs = 300): () => void {
  let enough = false;
  let timer: number | undefined;
  const stop = () => {
    window.clearTimeout(timer);
    io.disconnect();
    document.removeEventListener("visibilitychange", arm);
  };
  function arm() {
    window.clearTimeout(timer);
    if (!enough || document.visibilityState !== "visible") return;
    timer = window.setTimeout(() => {
      stop();
      onSeen();
    }, dwellMs);
  }
  const io = new IntersectionObserver(
    ([e]) => {
      const screen = e.rootBounds?.height ?? window.innerHeight;
      enough = e.isIntersecting && (e.intersectionRatio >= 0.5 || e.intersectionRect.height >= screen * 0.5);
      arm();
    },
    { threshold: [0, 0.25, 0.5, 0.75, 1] },
  );
  io.observe(el);
  document.addEventListener("visibilitychange", arm);
  return stop;
}

/**
 * A brief glow around the element (the app's colour), then back to normal. Played aside from its
 * classes and its own animations (a card's fade-in would replay otherwise).
 */
export function glow(el: HTMLElement): void {
  const style = getComputedStyle(el);
  const ink = style.getPropertyValue("--color-primary").trim();
  if (!ink || typeof el.animate !== "function") return;
  const on = `0 0 0 2px color-mix(in srgb, ${ink} 80%, transparent), 0 0 24px 2px color-mix(in srgb, ${ink} 50%, transparent)`;
  const off = "0 0 0 2px transparent, 0 0 24px 2px transparent";
  const radius = style.borderRadius === "0px" ? "12px" : style.borderRadius;
  el.animate(
    [
      { boxShadow: on, borderRadius: radius },
      { boxShadow: on, borderRadius: radius, offset: 0.35 },
      { boxShadow: off, borderRadius: radius },
    ],
    { duration: 1800, easing: "ease-out" },
  );
}
