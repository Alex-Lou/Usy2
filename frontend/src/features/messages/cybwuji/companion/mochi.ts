import { Spring, clamp, lerp, rnd, pick, n, DEG, inPoly, type Make, type Gen } from "./kit";
import { freeOn, nextPerch } from "./nav";

/*
   Mochi, le gourmand tout mou: a real jelly. Eighteen points held to his shape (shape matching),
   a little gravity: he squashes, wobbles, inches along, spreads out to nap, drips over edges.
    */
export const make: Make = (c) => {
  const { g, me, face, wait, until, bit, faceSVG, shadow, perchOf, landY } = c;
  const N = 18, rest: [number, number][] = [];
  for (let i = 0; i < N; i++) { const a = -Math.PI / 2 + (i / N) * Math.PI * 2, s = Math.sin(a); rest.push([22 * Math.cos(a), s < 0 ? 20 * s : 10 * s]); }
  { let cx = 0, cy = 0; for (const r of rest) { cx += r[0]; cy += r[1]; } cx /= N; cy /= N; for (const r of rest) { r[0] -= cx; r[1] -= cy; } }
  const maxR = Math.max(...rest.map((r) => r[1])), X0 = 150;
  const pts = rest.map(([x, y]) => ({ x: X0 + x, y: g.GROUND - maxR - 0.5 + y, px: X0 + x, py: g.GROUND - maxR - 0.5 + y }));
  const S = { sx: new Spring(1, 110, 8), sy: new Spring(1, 110, 8), shear: new Spring(0, 80, 8), dent: new Spring(0, 160, 13) };
  const M: { want: number | null; speed: number; ph: number; th: number; cx: number; cy: number; k: number; bsx: number; bsy: number; shearT: number; grab: number; gx: number; gy: number; ox: number; oy: number; dentX: number; contact: boolean; perchEl: Element | null; bottom: number; arms: number; armsT: number; fly: { t: number; x: number; y: number } | null; beanFront: boolean } = { ox: 0, oy: 0, want: null, speed: 30, ph: 0, th: 0, cx: X0, cy: g.GROUND - maxR, k: 0.2, bsx: 1, bsy: 1, shearT: 0, grab: -1, gx: 0, gy: 0, dentX: 0, contact: true, perchEl: null, bottom: g.GROUND, arms: 0, armsT: 0, fly: null, beanFront: false };
  const bean = { x: 260, y: g.GROUND - 3, vx: 0, vy: 0, rot: 0, vis: true };
  me.x = X0; me.y = g.GROUND; me.look = { x: 260, y: g.GROUND - 10 };
  const shape = (sx: number, sy: number, k = 0.2) => { M.bsx = sx; M.bsy = sy; M.k = k; };
  const toWorld = (x: number, y: number) => { const c = Math.cos(M.th), s = Math.sin(M.th); return [M.cx + x * c - y * s, M.cy + x * s + y * c]; };
  const mouthPt = () => toWorld(me.fv.v * 3 * S.sx.v, -3 + 5.5 * 1.25);
  function jumpTo(x: number, y: number, apex = 24) {
    const g = 900, dy = y - M.bottom, up = Math.max(apex, -dy + apex * 0.6), vy = -Math.sqrt(2 * g * up), tUp = -vy / g, tDown = Math.sqrt(Math.max(0.001, (2 * (up + dy)) / g));
    const vx = (x - M.cx) / (tUp + tDown), h = 1 / 60;
    for (const p of pts) { p.px = p.x - vx * h; p.py = p.y - vy * h; }
    M.contact = false;
  }
  function* inchTo(x: number, speed = 30): Gen { M.want = clamp(x, 28, g.W - 28); M.speed = speed; yield* until(() => M.want === null, 14); M.want = null; }
  function* down(): Gen { // off his bubble: he inches over the edge, and lets himself fall
    const p = perchOf(M.perchEl); if (!p) return;
    const dir = M.cx < (p.left + p.right) / 2 ? -1 : 1;
    yield* inchTo(dir < 0 ? p.left - 34 : p.right + 34, 34); yield* until(() => M.contact && !M.perchEl, 3);
  }
  const BH: Record<string, () => Gen> = {
    *parkour() { // boing from bubble to bubble (his jelly squashes at each landing)
      if (!M.perchEl) yield* BH.climb();
      const seen = new Set<Element>();
      for (let k = 0; k < 3 && M.perchEl; k++) {
        const p = perchOf(M.perchEl); if (!p) break;
        seen.add(p.el);
        const q = nextPerch(g, p, M.cx, M.bottom, seen); if (!q) break;
        const tx = clamp(freeOn(g, q.left + 24, q.right - 24, q.y, 36), 30, g.W - 30);
        yield* inchTo(clamp(tx, p.left + 22, p.right - 22), 36);
        me.face = Math.sign(tx - M.cx) || me.face; me.look.x = tx; me.look.y = q.y; face("wide", "cat");
        shape(1.22, 0.7); yield* wait(0.3); shape(0.9, 1.15);
        const r = perchOf(q.el); if (!r) break;
        jumpTo(tx, r.y, r.y < M.bottom ? 30 : 16); yield* wait(0.15); shape(1, 1); yield* until(() => M.contact, 3);
        face("happy", "cat"); yield* wait(0.35);
      }
      face("open", "cat");
    },
    *inch() { face("open", "cat"); const p = perchOf(M.perchEl); yield* inchTo(p ? freeOn(g, p.left + 24, p.right - 24, p.y, 36) : freeOn(g, 40, g.W - 40, g.GROUND, 36), rnd(22, 34)); me.look.x = M.cx + rnd(-90, 90); me.look.y = M.cy - rnd(0, 80); yield* wait(rnd(0.5, 1.2)); },
    *flop() { face("closed", "flat"); shape(1.38, 0.58, 0.12); yield* wait(0.6); bit("pfff", M.cx + me.face * 16, M.bottom - 30); yield* wait(rnd(2.5, 4)); face("open", "cat"); shape(1, 1); yield* wait(0.6); },
    *jiggle() { face("happy", "cat"); for (let i = 0; i < 8; i++) { shape(i % 2 ? 1.14 : 0.9, i % 2 ? 0.86 : 1.12); yield* wait(0.13); } shape(1, 1); yield* wait(0.5); face("open", "cat"); },
    *bean() {
      face("open", "cat"); yield* down();
      if (!bean.vis) { Object.assign(bean, { vis: true, x: M.cx, y: M.cy - 20, vx: me.face * 120, vy: -200 }); yield* wait(1); }
      for (let k = 0; k < 2; k++) {
        const side = bean.x > M.cx ? -1 : 1; yield* inchTo(bean.x + side * 27, 34); me.face = -side; me.look.x = bean.x; me.look.y = bean.y;
        face("wide", "cat"); shape(1.16, 0.84); yield* wait(0.18); shape(0.9, 1.12); bean.vx = me.face * rnd(90, 150); bean.vy = -rnd(80, 160); face("happy", "cat"); yield* wait(0.25); shape(1, 1);
        for (let t = 0; t < 2.5 && Math.abs(bean.vx) > 5; t += yield) { me.look.x = bean.x; me.look.y = bean.y; }
      }
      const side = bean.x > M.cx ? -1 : 1; yield* inchTo(bean.x + side * 23, 30); me.face = -side; face("wide", "o");
      M.armsT = 1; yield* wait(0.25); M.fly = { t: 0, x: bean.x, y: bean.y }; M.beanFront = true; yield* until(() => !bean.vis, 1); M.armsT = 0;
      for (let i = 0; i < 6; i++) { face("happy", i % 2 ? "cat" : "chomp"); shape(i % 2 ? 1 : 1.1, i % 2 ? 1 : 0.92); yield* wait(0.16); }
      shape(1, 1); bit("miam", M.cx, M.bottom - 46); yield* wait(1);
      face("wide", "o"); shape(0.9, 1.14); const m = mouthPt();
      Object.assign(bean, { vis: true, x: m[0] + me.face * 4, y: m[1], vx: me.face * 150, vy: -230 }); M.beanFront = false; yield* wait(0.2); shape(1, 1); face("happy", "cat"); yield* wait(0.8); face("open", "cat");
    },
    *hide() {
      if (!bean.vis) return yield* BH.jiggle();
      face("open", "cat"); yield* down(); yield* inchTo(bean.x, 26);
      face("open", "smile"); me.look.x = M.cx - me.face * 70; me.look.y = M.cy - 60;
      for (let i = 0; i < 3; i++) { bit("♪", M.cx + me.face * 20, M.bottom - 36); yield* wait(0.8); }
      Object.assign(bean, { x: M.cx, y: M.bottom - 4, vx: -me.face * 170, vy: -220 }); face("wide", "o"); shape(0.9, 1.15); bit("!", M.cx, M.bottom - 48); yield* wait(0.3); shape(1, 1); face("happy", "cat"); yield* wait(0.8); face("open", "cat");
    },
    *climb() {
      const ps = g.PR.filter((p) => p.right - p.left > 80 && p.y > g.GROUND - 250 && p.y < g.GROUND - 40);
      if (M.perchEl || !ps.length) return yield* BH.inch();
      const p0 = pick(ps), under = clamp((p0.left + p0.right) / 2, 40, g.W - 40);
      face("wide", "cat"); yield* inchTo(under + (M.cx < under ? -48 : 48), 34); me.face = Math.sign(under - M.cx) || 1;
      me.look.x = under; me.look.y = p0.y; shape(1.22, 0.68); yield* wait(0.4); shape(0.88, 1.16);
      const q = perchOf(p0.el); if (!q) return; jumpTo(under, q.y, 34); yield* wait(0.2); shape(1, 1); yield* until(() => M.contact, 3);
      face("happy", "cat"); yield* wait(0.7);
      const r = perchOf(M.perchEl); if (!r) return;
      const dir = Math.random() < 0.5 ? -1 : 1, edge = dir < 0 ? r.left : r.right;
      yield* inchTo(edge - dir * 6, 24); face("closed", "smile"); shape(1.25, 0.72, 0.05); yield* wait(4);
      shape(1, 1, 0.2); yield* inchTo(edge + dir * 44, 30); yield* until(() => M.contact && !M.perchEl, 3);
      face("wide", "o"); shape(1.3, 0.66); yield* wait(0.3); shape(1, 1); face("happy", "cat"); yield* wait(0.6); face("open", "cat");
    },
    *sleep() {
      face("closed", "flat"); shape(1.32, 0.62, 0.14);
      for (let t = 0; t < 22; t += yield) { M.bsy = 0.62 + Math.sin(t * 1.7) * 0.03; M.bsx = 1.32 - Math.sin(t * 1.7) * 0.03; if (Math.random() < 0.012) bit("z", M.cx + me.face * 14, M.bottom - 26); }
      face("open", "cat"); shape(0.9, 1.2); yield* wait(0.4); shape(1, 1);
    },
  };
  const springs = Object.values(S); // (once: not a new list each image)
  return {
    life: [["inch", 3], ["flop", 1.6], ["jiggle", 1.2], ["bean", 2.4], ["hide", 1.2], ["climb", 1.4], ["parkour", 1.8]], B: BH,
    calm() { M.want = null; M.armsT = 0; M.shearT = 0; shape(1, 1); S.dent.t = 0; me.blush.t = 0; if (M.fly) { M.fly = null; bean.vis = true; M.beanFront = false; } },
    step(dt) {
      const h = dt / 2, moving = M.want !== null && !me.held;
      if (moving) M.ph += dt * (M.speed / 6);
      S.sx.t = M.bsx * (moving ? 1 + 0.1 * Math.sin(M.ph) : 1); S.sy.t = M.bsy * (moving ? 1 - 0.1 * Math.sin(M.ph) : 1);
      S.shear.t = moving ? me.face * 0.22 * Math.sin(M.ph + 1.2) : M.shearT;
      for (const s of springs) s.step(dt);
      M.arms = lerp(M.arms, M.armsT, 0.25);
      for (let sub = 0; sub < 2; sub++) {
        let avx = 0; for (const p of pts) avx += p.x - p.px; avx /= N;
        if (moving && M.contact) { // the crawl: a surge, then a gather
          const dx = (M.want ?? M.cx) - M.cx;
          if (Math.abs(dx) < 3) M.want = null;
          else { me.face = Math.sign(dx); const surge = 0.3 + 0.7 * Math.max(0, Math.sin(M.ph)), vw = Math.sign(dx) * Math.min(M.speed, Math.abs(dx) * 3 + 6) * surge * h; for (const p of pts) p.px -= (vw - avx) * 0.3; }
        }
        for (const p of pts) { const vx = (p.x - p.px) * 0.99, vy = (p.y - p.py) * 0.99; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + 900 * h * h; }
        // shape matching: the best rotation of his rest shape onto where his points are, and a pull toward it
        let cx = 0, cy = 0; for (const p of pts) { cx += p.x; cy += p.y; } cx /= N; cy /= N;
        let a = 0, bb = 0; for (let i = 0; i < N; i++) { const qx = pts[i].x - cx, qy = pts[i].y - cy, [rx, ry] = rest[i]; a += rx * qy - ry * qx; bb += rx * qx + ry * qy; }
        let th = Math.atan2(a, bb); th = me.held ? clamp(th, -0.35, 0.35) : clamp(th, -0.4, 0.4) * 0.6;
        const c = Math.cos(th), s = Math.sin(th), k = me.held ? 0.16 : M.k;
        for (let i = 0; i < N; i++) {
          const rx = rest[i][0] * S.sx.v - S.shear.v * rest[i][1]; let ry = rest[i][1] * S.sy.v;
          if (S.dent.v > 0.01 && ry < 0) ry += S.dent.v * 8 * Math.exp(-((cx + rx - M.dentX) ** 2) / 70);
          const p = pts[i]; p.x += (cx + rx * c - ry * s - p.x) * k; p.y += (cy + rx * s + ry * c - p.y) * k;
        }
        if (M.grab >= 0) { // carried: his whole body is drawn after the finger (where it was taken), and hangs a little under its weight
          const dx = (M.gx - M.ox - cx) * 0.16, dy = (M.gy - M.oy - cy) * 0.16;
          for (const p of pts) { p.x += dx; p.y += dy; }
        }
        let contact = false;
        for (const p of pts) {
          if (p.y > g.GROUND) { p.y = g.GROUND; contact = true; p.px = p.x - (p.x - p.px) * 0.5; }
          for (const q of g.PR) if (p.x > q.left && p.x < q.right && p.py <= q.y + 7 && p.y > q.y && p.y < q.y + 24) { p.y = q.y; contact = true; p.px = p.x - (p.x - p.px) * 0.5; }
          if (p.x < 4) p.x = 4; if (p.x > g.W - 4) p.x = g.W - 4;
        }
        M.contact = contact; M.cx = cx; M.cy = cy; M.th = th;
      }
      let by = -1e9; for (const p of pts) by = Math.max(by, p.y);
      M.bottom = by; M.perchEl = null; for (const q of g.PR) if (Math.abs(q.y - by) < 1.5 && M.cx > q.left && M.cx < q.right) M.perchEl = q.el;
      me.x = M.cx; me.y = by;
      // his bean: it bounces, rolls, flies into his mouth
      if (M.fly) { M.fly.t += dt / 0.35; const m = mouthPt(), k = Math.min(1, M.fly.t); bean.x = lerp(M.fly.x, m[0], k); bean.y = lerp(M.fly.y, m[1], k) - Math.sin(k * Math.PI) * 14; if (M.fly.t >= 1) { M.fly = null; bean.vis = false; } }
      else if (bean.vis) {
        const py = bean.y; bean.vy += 900 * dt; bean.x += bean.vx * dt; bean.y += bean.vy * dt;
        if (bean.x < 5) { bean.x = 5; bean.vx = Math.abs(bean.vx) * 0.5; } if (bean.x > g.W - 5) { bean.x = g.W - 5; bean.vx = -Math.abs(bean.vx) * 0.5; }
        const s = landY(bean.x, py, bean.y, 3);
        if (s && bean.vy > 0) { bean.y = s.y - 3; bean.vy = bean.vy > 60 ? -bean.vy * 0.35 : 0; bean.vx *= Math.pow(0.2, dt); }
        bean.rot += (bean.vx * dt) / 3.5;
      }
    },
    draw() {
      const f = me.fv.v, P = pts;
      let d = `M${n(P[0].x)} ${n(P[0].y)}`;
      for (let i = 0; i < N; i++) { const p0 = P[(i - 1 + N) % N], p1 = P[i], p2 = P[(i + 1) % N], p3 = P[(i + 2) % N]; d += ` C${n(p1.x + (p2.x - p0.x) / 6)} ${n(p1.y + (p2.y - p0.y) / 6)} ${n(p2.x - (p3.x - p1.x) / 6)} ${n(p2.y - (p3.y - p1.y) / 6)} ${n(p2.x)} ${n(p2.y)}`; }
      d += "Z";
      const ear = (i: number) => { const p = P[i], dx = p.x - M.cx, dy = p.y - M.cy, l = Math.hypot(dx, dy) || 1, x = p.x + (dx / l) * 2.5, y = p.y + (dy / l) * 2.5; return `<circle class="ln bd" cx="${n(x)}" cy="${n(y)}" r="6.4"/><circle class="gl" cx="${n(x)}" cy="${n(y)}" r="6.4"/>`; };
      const m = mouthPt();
      const arm = (i: number, side: number) => { const p = P[i], ex = lerp(p.x + side * 5, m[0] + side * 4, M.arms), ey = lerp(p.y + 6, m[1] + 1, M.arms), q = `M${n(p.x - side)} ${n(p.y)} Q${n(p.x + side * 5)} ${n(p.y + 1)} ${n(ex)} ${n(ey)}`; return `<path class="leg" stroke-width="4" d="${q}"/><path class="legin" stroke-width="1.6" d="${q}"/>`; };
      const fc = toWorld(f * 3 * S.sx.v, -3);
      const rig = ear(N - 2) + ear(2) + `<path class="ln bd" d="${d}"/><path class="gl" d="${d}"/>` + faceSVG(fc[0], fc[1], { s: 1.25, gap: 5.8, rot: M.th / DEG, cheeks: 0.5 }) + arm(13, -1) + arm(5, 1);
      const beanSVG = bean.vis ? `<g transform="translate(${n(bean.x)} ${n(bean.y)}) rotate(${n(bean.rot / DEG)})"><path class="tln bd" d="M-4.6 -0.6 C-4.6 -3.6 -0.8 -3.8 0.2 -2.2 C1 -1 2.4 -3.2 4 -1.8 C5.4 -0.4 4.2 3 0 3 C-3 3 -4.6 1.8 -4.6 -0.6 Z"/><path class="tgl" d="M-4.6 -0.6 C-4.6 -3.6 -0.8 -3.8 0.2 -2.2 C1 -1 2.4 -3.2 4 -1.8 C5.4 -0.4 4.2 3 0 3 C-3 3 -4.6 1.8 -4.6 -0.6 Z"/></g>` : "";
      return { shadow: shadow(M.cx, M.bottom, 22), back: M.beanFront ? "" : beanSVG, rig, front: M.beanFront ? beanSVG : "" };
    },
    hit: (x, y) => inPoly(x, y, pts) || Math.hypot(x - M.cx, y - M.cy) < 18,
    *message(bub) {
      face("wide", "o"); bit("!", M.cx, M.bottom - 48); jumpTo(M.cx, M.bottom, 26); yield* until(() => M.contact, 2);
      const r = perchOf(bub); if (!r) return; const mid = (r.left + r.right) / 2; me.look.x = mid; me.look.y = r.y + 10;
      if (!M.perchEl) yield* inchTo(clamp(mid + (M.cx < mid ? -60 : 60), 40, g.W - 40), 40);
      shape(0.84, 1.3); face("open", "o"); yield* wait(2.2); shape(1, 1); face("happy", "cat"); yield* wait(0.5); face("open", "cat");
    },
    *typing() {
      yield* down(); yield* inchTo(70, 38); me.face = 1; me.look.x = 60; me.look.y = g.H + 20; face("wide", "cat");
      for (let i = 0; i < 6; i++) { shape(0.86, 1.26); M.shearT = i % 2 ? 0.25 : -0.25; yield* wait(0.5); }
      M.shearT = 0; shape(1, 1); face("open", "cat");
    },
    *petted(x) {
      M.dentX = x; S.dent.t = 1; face("happy", "cat"); me.blush.t = 1; bit("mmh", x, M.bottom - 46);
      yield* wait(0.45); S.dent.t = 0; yield* wait(0.25); yield* BH.jiggle(); me.blush.t = 0;
    },
    grab(x, y) { let best = 0, bd = 1e9; pts.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = i; } }); M.grab = best; M.gx = x; M.gy = y; M.ox = x - M.cx; M.oy = y - M.cy; M.want = null; shape(0.9, 1.14); face("wide", "o"); },
    drag(x, y) { M.gx = x; M.gy = y; },
    *droppedOn(bub) { // set down on a message: he squeezes up onto it, and wobbles there
      M.grab = -1; shape(1, 1);
      const p = perchOf(bub); if (!p) return;
      jumpTo(clamp(M.cx, p.left + 22, p.right - 22), p.y, 20); yield* until(() => M.contact && M.perchEl === bub, 3);
      yield* BH.jiggle();
    },
    *drop() { M.grab = -1; shape(1, 1); for (const p of pts) { p.px = p.x - clamp(p.x - p.px, -6, 6); p.py = p.y - clamp(p.y - p.py, -6, 6); } yield* until(() => M.contact, 4); face("closed", "flat"); shape(1.3, 0.65); yield* wait(0.35); shape(1, 1); face("happy", "cat"); yield* wait(0.7); face("open", "cat"); },
    /* ── His ways: all jelly, all heart ── */
    *goTo(x) { if (M.perchEl) yield* down(); yield* inchTo(x, 70); },
    *stuck(side) { // his face squashed on the glass, he slides down leaving a trail, tries two jumps, then sulks flat
      const edge = side < 0 ? 0 : g.W;
      if (M.perchEl) yield* down();
      yield* inchTo(edge - side * 30, 44); me.face = side; me.look.x = edge + side * 40; me.look.y = M.cy;
      face("wide", "o"); jumpTo(edge - side * 18, M.bottom, 26); yield* wait(0.25);
      shape(0.72, 1.22, 0.3); M.shearT = side * 0.35; face("closed", "o"); c.glass("smear", edge - side * 4, M.cy - 22); c.glass("fog", edge - side * 4, M.cy - 4);
      bit("mmmf", M.cx - side * 20, M.bottom - 50); yield* until(() => M.contact, 2); yield* wait(1.2);
      M.shearT = 0; shape(1, 1, 0.2); face("open", "cat");
      for (const w of ["hop", "hop !"]) { shape(1.25, 0.7); yield* wait(0.3); shape(0.88, 1.15); jumpTo(edge - side * 20, M.bottom, 36); bit(w, M.cx, M.bottom - 50); yield* wait(0.2); shape(1, 1); yield* until(() => M.contact, 3); c.glass("knock", edge - side * 3, M.cy - 10); yield* wait(0.3); }
      me.face = -side; face("closed", "flat"); shape(1.38, 0.58, 0.12); bit("pfff", M.cx, M.bottom - 30); yield* wait(2.4);
      shape(1, 1); face("open", "cat"); yield* BH.jiggle();
    },
    *prank(b) { // he sits on one of their messages and melts over it: it turns to jelly for a moment
      if (M.perchEl !== b) {
        if (M.perchEl) yield* down();
        const p = perchOf(b); if (!p || p.y < g.GROUND - 260) return;
        const under = clamp((p.left + p.right) / 2, 40, g.W - 40);
        yield* inchTo(under + (M.cx < under ? -48 : 48), 40); shape(1.22, 0.68); yield* wait(0.3); shape(0.88, 1.16);
        const q = perchOf(b); if (!q) return; jumpTo(under, q.y, 34); yield* wait(0.2); shape(1, 1); yield* until(() => M.contact, 3);
        if (M.perchEl !== b) return;
      }
      face("happy", "cat"); bit("hihi", M.cx, M.bottom - 46); yield* wait(0.5);
      face("closed", "smile"); shape(1.45, 0.52, 0.1); c.prankOn(b, "jelly", 5); bit("blob", M.cx, M.bottom - 30);
      for (let i = 0; i < 6; i++) { M.shearT = i % 2 ? 0.2 : -0.2; yield* wait(0.25); }
      M.shearT = 0; shape(1, 1); face("happy", "cat"); yield* wait(0.6); yield* down(); face("open", "cat");
    },
    *caught() { // he balls up small, blushing, « mm ! », then wobbles off
      M.shearT = 0; shape(0.78, 0.8, 0.3); face("wide", "o"); me.blush.t = 1; bit("mm !", M.cx, M.bottom - 44); yield* wait(1.2);
      shape(1, 1, 0.2); face("happy", "cat"); yield* down(); yield* inchTo(clamp(M.cx + rnd(-140, 140), 40, g.W - 40), 44); me.blush.t = 0; face("open", "cat");
    },
    *play(o) { // a trampoline: he flattens beside the other one, boing, boing
      if (M.perchEl) yield* down();
      me.face = Math.sign(o.me.x - M.cx) || 1; face("happy", "cat"); bit("hop !", M.cx, M.bottom - 46);
      for (let i = 0; i < 2; i++) { shape(1.5, 0.5, 0.12); yield* wait(0.35); o.reach("bounce"); shape(0.86, 1.2); yield* wait(0.25); shape(1, 1); yield* wait(1.2); }
      yield* BH.jiggle();
    },
    *playedWith(kind, from) {
      me.look.x = from.x; me.look.y = from.y; me.face = Math.sign(from.x - M.cx) || me.face;
      if (kind === "lullaby") { face("closed", "flat"); shape(1.32, 0.62, 0.14); for (let i = 0; i < 3; i++) { bit("z", M.cx + me.face * 14, M.bottom - 26); yield* wait(1); } face("wide", "o"); shape(0.9, 1.2); yield* wait(0.3); shape(1, 1); }
      else if (kind === "shower") { face("happy", "chomp"); bit("glouglou", M.cx, M.bottom - 50); shape(1.15, 1.15, 0.12); yield* wait(1.5); shape(1, 1); face("happy", "cat"); yield* wait(0.5); }
      else if (kind === "bounce") { M.grab = -1; shape(0.85, 1.2); jumpTo(M.cx + rnd(-10, 10), M.bottom, 70); bit("boing", M.cx, M.bottom - 50); yield* wait(0.2); shape(1, 1); yield* until(() => M.contact, 3); shape(1.3, 0.66); yield* wait(0.25); shape(1, 1); }
      else if (kind === "letter") { face("wide", "o"); M.armsT = 1; yield* wait(0.6); face("happy", "cat"); me.blush.t = 1; bit("♡", M.cx, M.bottom - 50); yield* wait(1.2); M.armsT = 0; me.blush.t = 0; }
      else { face("happy", "cat"); yield* BH.jiggle(); }
      face("open", "cat");
    },
    tricks: (() => {
      const pickTheirs = () => { const l = c.theirs().filter((p) => p.y > 60 && p.y < g.GROUND - 60); return l.length ? pick(l) : null; };
      function* onto(el: Element): Gen { // up onto that message
          if (M.perchEl === el) return;
          if (M.perchEl) yield* down();
          const p = perchOf(el); if (!p) return;
          const under = clamp((p.left + p.right) / 2, 40, g.W - 40);
          yield* inchTo(under + (M.cx < under ? -48 : 48), 40); shape(1.22, 0.68); yield* wait(0.3); shape(0.88, 1.16);
          const q2 = perchOf(el); if (!q2) return; jumpTo(under, q2.y, 34); yield* wait(0.2); shape(1, 1); yield* until(() => M.contact, 3);
      }
      return {
        *jelly() { face("happy", "cat"); c.screen("jelly", 5); bit("gloup", M.cx, M.bottom - 48); yield* BH.jiggle(); yield* wait(2); face("open", "cat"); },
        *engulf() { // he climbs on one of their messages and wraps it in jelly, then lets it go
          const low = c.theirs().filter((p) => p.y > g.GROUND - 260 && p.y < g.GROUND - 40), q = low.length ? pick(low) : null; if (!q) return; // (one he can jump onto)
          yield* onto(q.el); if (M.perchEl !== q.el) return;
          face("closed", "smile"); shape(1.5, 0.5, 0.08); c.mark(q.el, "cyb-engulf", 4); bit("miam…", M.cx, M.bottom - 34);
          for (let i = 0; i < 6; i++) { M.shearT = i % 2 ? 0.15 : -0.15; yield* wait(0.5); }
          M.shearT = 0; shape(1, 1); face("happy", "cat"); bit("pop", M.cx, M.bottom - 44); yield* wait(0.5); yield* down();
        },
        *crunch() { // he bites one letter off a message… and spits it back
          const q = pickTheirs(); if (!q) return;
          const at = c.rewrite(q.el, "caveat", 3.2, { letter: true }); if (!at) return;
          face("happy", "chomp"); bit("crac", at.x, at.y - 12); for (let i = 0; i < 5; i++) c.fx("dot", at.x, at.y + 6, rnd(-50, 50), rnd(20, 80), 0.6, 0.8);
          for (let i = 0; i < 6; i++) { face("happy", i % 2 ? "cat" : "chomp"); yield* wait(0.2); }
          yield* wait(1.4); face("wide", "o"); bit("pfft", M.cx, M.bottom - 46); yield* wait(0.8); face("open", "cat");
        },
        *wobble() { face("wide", "laugh"); bit("boing", M.cx, M.bottom - 48); c.mark(null, "cyb-wobble", 1.4); for (let i = 0; i < 8; i++) { shape(i % 2 ? 1.2 : 0.86, i % 2 ? 0.8 : 1.16); yield* wait(0.15); } shape(1, 1); face("happy", "cat"); yield* wait(0.6); face("open", "cat"); },
        *photo() { face("happy", "cat"); yield* c.onHeader("photo", "sit", 3.5, () => { me.blush.t = 1; }); me.blush.t = 0; face("open", "cat"); },
      };
    })(),
    toyHue: 355,
    extent: [48, 36, 2],
  };
};
