import { useEffect, useRef } from "react";

/*
 * 🌧 Rain over a profile's cover (Mon profil › Couverture › Pluie): fine streaks in three depths (far:
 * thin, faint and slow; near: longer, brighter, faster), slanted by a soft wind that changes slowly,
 * a few splashes where they land, a light mist low. Over the photo, never on it: the photo stays as it
 * is. 30 images a second at most, only while it is on screen and the app in sight; one still image
 * when the phone asks for less motion.
 */

interface Drop {
  x: number;
  y: number;
  z: number; // depth 0 (far) … 1 (near)
  len: number;
  v: number;
}
interface Splash {
  x: number;
  y: number;
  t: number;
}

const COUNT = 140, STEP = 1 / 30;

export function CoverRain() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext("2d");
    if (!canvas || !g) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const css = getComputedStyle(canvas);
    const ink = css.getPropertyValue("--cover-rain").trim() || "white";
    const mist = css.getPropertyValue("--cover-rain-mist").trim() || "white";
    let W = 1, H = 1, raf = 0, seen = true, last = performance.now(), acc = 0, t = 0;
    const drops: Drop[] = [];
    const splashes: Splash[] = [];
    const spawn = (d: Drop, anywhere: boolean) => {
      d.z = Math.random();
      d.x = Math.random() * (W + 80) - 40;
      d.y = anywhere ? Math.random() * H : -20 - Math.random() * 60;
      d.len = 6 + d.z * 16;
      d.v = 380 + d.z * 520;
    };
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = canvas.clientWidth || 1;
      H = canvas.clientHeight || 1;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    for (let i = 0; i < COUNT; i++) {
      const d = { x: 0, y: 0, z: 0, len: 0, v: 0 };
      spawn(d, true);
      drops.push(d);
    }
    const draw = (dt: number) => {
      t += dt;
      const wind = 0.16 + Math.sin(t * 0.25) * 0.06; // (it leans a little more, a little less)
      g.clearRect(0, 0, W, H);
      // the mist, low
      const m = g.createLinearGradient(0, H * 0.55, 0, H);
      m.addColorStop(0, "transparent");
      m.addColorStop(1, mist);
      g.globalAlpha = 0.12;
      g.fillStyle = m;
      g.fillRect(0, H * 0.55, W, H * 0.45);
      // the drops, far ones first
      g.strokeStyle = ink;
      g.lineCap = "round";
      for (let layer = 0; layer < 3; layer++) {
        g.globalAlpha = 0.18 + layer * 0.16;
        g.lineWidth = 0.6 + layer * 0.45;
        g.beginPath();
        for (const d of drops) {
          if (Math.min(2, Math.floor(d.z * 3)) !== layer) continue;
          d.y += d.v * dt;
          d.x += d.v * wind * dt;
          if (d.y > H + 10) {
            if (d.z > 0.6 && splashes.length < 30) splashes.push({ x: d.x, y: H - 4 - Math.random() * 10, t: 0 });
            spawn(d, false);
          }
          g.moveTo(d.x, d.y);
          g.lineTo(d.x - d.len * wind, d.y - d.len);
        }
        g.stroke();
      }
      // where they land: a tiny ring that opens and fades
      g.lineWidth = 0.8;
      for (let i = splashes.length - 1; i >= 0; i--) {
        const s = splashes[i];
        s.t += dt;
        const k = s.t / 0.35;
        if (k >= 1) {
          splashes.splice(i, 1);
          continue;
        }
        g.globalAlpha = 0.45 * (1 - k);
        g.beginPath();
        g.ellipse(s.x, s.y, 1 + k * 5, 0.5 + k * 1.6, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (!seen || document.visibilityState !== "visible") {
        last = now;
        return;
      }
      acc += Math.min(0.1, (now - last) / 1000);
      last = now;
      if (acc < STEP) return;
      draw(acc);
      acc = 0;
    };
    if (still) draw(0);
    else raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(() => {
      size();
      if (still) draw(0);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (seen = !!e?.isIntersecting));
    io.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
    };
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />;
}
