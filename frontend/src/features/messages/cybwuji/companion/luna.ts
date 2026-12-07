import { Spring, clamp, lerp, rnd, pick, n, DEG, type Make, type Gen, type Perch } from "./kit";
import { freeSpot, gapPath } from "./nav";

/*
   Luna, la rêveuse: a crescent that floats (no weight: she glides, slows down, drifts back up), a
   little star hanging from her horn on a thread (a real pendulum), a little planet on a tilted orbit
   (it passes in front of her, then behind). Set on a bubble, she rocks on her round back.
    */
export const make: Make = (c) => {
  const { g, me, hold, follow, face, wait, until, bit, faceSVG, shadow, perchOf } = c;
  const R = 20, RI = 15.5, K = 54400;
  const S = { psi: new Spring(-Math.PI / 2 + 0.7, 30, 8), d: new Spring(8.5, 30, 8), glow: new Spring(0, 30, 8) };
  const Lm: { mode: "float" | "rock"; tx: number; ty: number; th: number; om: number; x0: number; perchEl: Element | null; push: number; spin: number; flicked: boolean } = { mode: "float", tx: 220, ty: 240, th: 0, om: 0, x0: 0, perchEl: null, push: 0, spin: 1, flicked: false };
  me.x = 220; me.y = 240; me.look = { x: 200, y: 300 };
  const chain = Array.from({ length: 4 }, (_, i) => ({ x: me.x + 14, y: me.y - 18 + i * 4.2, px: me.x + 14, py: me.y - 18 + i * 4.2 }));
  const planet = { rx: 34, rz: 0, vx: 0, vz: 40 };
  function geom() { // her shape: a circle with a circle taken out of it
    const psi = S.psi.v, d = Math.max(5.2, S.d.v), ux = Math.cos(psi), uy = Math.sin(psi), nx = -uy, ny = ux;
    const a = (d * d + R * R - RI * RI) / (2 * d), hh = Math.sqrt(Math.max(0.01, R * R - a * a));
    const cx = me.x, cy = me.y + (Lm.mode === "float" && !me.held ? Math.sin(g.T * 1.3) * 2 : 0);
    return { psi, d, ux, uy, cx, cy, P1: [cx + a * ux + hh * nx, cy + a * uy + hh * ny], P2: [cx + a * ux - hh * nx, cy + a * uy - hh * ny], beta: Math.atan2(hh, a), g1: Math.atan2(hh, a - d) };
  }
  function path(gm: ReturnType<typeof geom>) {
    const p = [];
    for (let i = 0; i <= 22; i++) { const ang = gm.psi + gm.beta + (i / 22) * (2 * Math.PI - 2 * gm.beta); p.push([gm.cx + Math.cos(ang) * R, gm.cy + Math.sin(ang) * R]); }
    const icx = gm.cx + gm.ux * gm.d, icy = gm.cy + gm.uy * gm.d;
    for (let i = 1; i < 22; i++) { const ang = gm.psi - gm.g1 - (i / 22) * (2 * Math.PI - 2 * gm.g1); p.push([icx + Math.cos(ang) * RI, icy + Math.sin(ang) * RI]); }
    return "M" + p.map((q) => n(q[0]) + " " + n(q[1])).join(" L") + " Z";
  }
  function* floatTo(x: number, y: number, tol = 4, max = 12): Gen { Lm.mode = "float"; Lm.perchEl = null; Lm.tx = clamp(x, 28, g.W - 28); Lm.ty = clamp(y, 30, g.GROUND - R - 2); yield* until(() => Math.hypot(me.x - Lm.tx, me.y - Lm.ty) < tol && Math.hypot(me.vx, me.vy) < 14, max); }
  function* settle(p: Perch | null, x: number): Gen { // down onto a bubble (or the ground), slowly, then she rocks
    const sy = () => (p ? perchOf(p.el)?.y ?? g.GROUND : g.GROUND);
    yield* floatTo(x, sy() - R - 16, 5);
    for (let t = 0; t < 4 && Math.abs(me.y - (sy() - R)) > 1.5; t += yield) { Lm.ty = sy() - R; Lm.tx = x; }
    Lm.mode = "rock"; Lm.perchEl = p ? p.el : null; Lm.x0 = me.x; Lm.th = 0; Lm.om = clamp(me.vx / R, -0.6, 0.6);
  }
  const perchList = () => g.PR.filter((p) => p.right - p.left > 70 && p.y > 60);
  const BH: Record<string, () => Gen> = {
    *drift() { face("open", "smile"); const [tx, ty] = freeSpot(g, 60, g.GROUND - 90); for (const [x, y] of gapPath(g, me.y, ty).slice(0, 3)) yield* floatTo(x, y, 14, 6); yield* floatTo(tx, ty, 6); me.look.x = me.x + rnd(-80, 80); me.look.y = me.y + rnd(-60, 40); yield* wait(rnd(1, 2)); },
    *dream() { face("closed", "smile"); for (let i = 0; i < 5; i++) { bit(pick(["✧", "·", "✦"]), me.x + rnd(-40, 40), me.y - rnd(20, 50)); yield* wait(0.7); } face("open", "smile"); },
    *rock() {
      const ps = perchList(), p = ps.length && Math.random() < 0.8 ? pick(ps) : null;
      yield* settle(p, p ? rnd(p.left + 26, p.right - 26) : rnd(50, g.W - 50)); face("closed", "smile");
      for (let tt = 0; tt < 7 && Lm.mode === "rock"; tt += yield) { Lm.push = Math.sin(tt * 2.65) * 1.1; if (Math.random() < 0.02) bit("♪", me.x + rnd(-10, 20), me.y - 30); }
      Lm.push = 0; yield* wait(1.2); face("open", "smile"); yield* floatTo(me.x, me.y - 40, 6);
    },
    *planet() {
      face("open", "smile");
      for (let tt = 0; tt < 6; tt += yield) {
        me.look.x = me.x + planet.rx; me.look.y = me.y + planet.rz * 0.3;
        if (tt > 1.5 && !Lm.flicked && planet.rz > 15) { Lm.flicked = true; planet.vx *= 1.8; planet.vz *= 1.8; face("happy", "laugh"); bit("hop", me.x + planet.rx, me.y - 10); }
      }
      Lm.flicked = false; face("open", "smile");
    },
    *phases() { face("closed", "smile"); S.d.t = 16; yield* wait(1.6); S.d.t = 5.4; yield* wait(1.8); S.d.t = 8.5; yield* wait(1.2); face("open", "smile"); },
    *sleep() {
      const ps = perchList(), p = ps.length ? pick(ps) : null;
      yield* settle(p, p ? rnd(p.left + 26, p.right - 26) : rnd(50, g.W - 50)); face("closed", "smile");
      for (let tt = 0; tt < 20 && Lm.mode === "rock"; tt += yield) { Lm.push = Math.sin(tt * 2.65) * 0.45; if (Math.random() < 0.012) bit("z", me.x + 16, me.y - 28); }
      Lm.push = 0; face("open", "smile"); yield* floatTo(me.x, me.y - 40, 6);
    },
  };
  const springs = Object.values(S); // (once: not a new list each image)
  return {
    life: [["drift", 4], ["dream", 1.6], ["rock", 2.4], ["planet", 2], ["phases", 1]], B: BH,
    calm() { Lm.push = 0; S.glow.t = 0; Lm.spin = 1; me.blush.t = 0; if (Lm.mode === "rock") { Lm.mode = "float"; Lm.tx = me.x; Lm.ty = me.y - 10; } },
    step(dt) {
      for (const s of springs) s.step(dt);
      const vx0 = me.vx;
      if (me.held) follow(dt, 70, 13); // floaty: she drifts after the finger
      else if (Lm.mode === "float") { // no weight: she glides toward where she wants to be, slows down softly
        const ax = (Lm.tx - me.x) * 1.3 - me.vx * 1.8, ay = (Lm.ty - me.y) * 1.3 - me.vy * 1.8;
        me.vx += ax * dt; me.vy += ay * dt; const sp = Math.hypot(me.vx, me.vy); if (sp > 75) { me.vx *= 75 / sp; me.vy *= 75 / sp; }
        me.x += me.vx * dt; me.y += me.vy * dt;
        if (Math.abs(me.vx) > 6) me.face = Math.sign(me.vx);
        S.psi.t = -Math.PI / 2 + 0.75 * me.fv.v;
      } else { // rocking: her round back rolls on the bubble; her weight, low in her, brings her back
        const q = perchOf(Lm.perchEl); if (Lm.perchEl && !q) { Lm.mode = "float"; Lm.tx = me.x; Lm.ty = me.y; }
        Lm.om += (-7 * Lm.th - 0.45 * Lm.om + Lm.push) * dt; Lm.th = clamp(Lm.th + Lm.om * dt, -0.9, 0.9);
        me.x = Lm.x0 + R * Lm.th; me.y = (q ? q.y : g.GROUND) - R; me.vx = R * Lm.om; me.vy = 0;
        S.psi.v = lerp(S.psi.v, -Math.PI / 2 + Lm.th, 0.35); S.psi.t = S.psi.v; S.psi.vel = 0;
      }
      // the little planet: pulled by her, it lags when she moves (a tilted orbit, seen from the side)
      const ax = clamp((me.vx - vx0) / dt, -2000, 2000), r = Math.max(12, Math.hypot(planet.rx, planet.rz)), pull = -K / (r * r * r);
      planet.vx += (pull * planet.rx - ax * 0.5) * dt; planet.vz += pull * planet.rz * dt;
      const vr = (planet.vx * planet.rx + planet.vz * planet.rz) / r; planet.vx -= (planet.rx / r) * vr * 0.4 * dt; planet.vz -= (planet.rz / r) * vr * 0.4 * dt;
      const vt = (planet.rx * planet.vz - planet.rz * planet.vx) / r, dv = (Math.sign(vt || 1) * Math.sqrt(K / r) * Lm.spin - vt) * 0.3 * dt;
      planet.vx += (-planet.rz / r) * dv; planet.vz += (planet.rx / r) * dv;
      if (r > 55) { planet.vx -= (planet.rx / r) * 30 * dt; planet.vz -= (planet.rz / r) * 30 * dt; }
      planet.rx += planet.vx * dt; planet.rz += planet.vz * dt;
      // the star on its thread, hanging from her upper horn
      const gm = geom(), horn = gm.P1[1] < gm.P2[1] ? gm.P1 : gm.P2;
      chain[0].x = horn[0]; chain[0].y = horn[1];
      for (let i = 1; i < chain.length; i++) { const p = chain[i], vx = (p.x - p.px) * 0.985, vy = (p.y - p.py) * 0.985; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + 500 * dt * dt; }
      for (let k = 0; k < 4; k++) for (let i = 1; i < chain.length; i++) { const a = chain[i - 1], b = chain[i], dx = b.x - a.x, dy = b.y - a.y, dd = Math.hypot(dx, dy) || 1, e = (dd - 4.2) / dd; if (i > 1) { a.x += dx * e * 0.5; a.y += dy * e * 0.5; b.x -= dx * e * 0.5; b.y -= dy * e * 0.5; } else { b.x -= dx * e; b.y -= dy * e; } }
    },
    draw() {
      const gm = geom(), d = path(gm), tk = R - RI + gm.d, s = clamp(tk / 13, 0.75, 1.35) * 0.92;
      const fc = [gm.cx - (gm.ux * (R + RI - gm.d)) / 2, gm.cy - (gm.uy * (R + RI - gm.d)) / 2], rot = ((gm.psi + Math.PI / 2) / DEG) * 0.6;
      const halo = S.glow.v > 0.02 ? `<circle cx="${n(gm.cx)}" cy="${n(gm.cy)}" r="${n(R * 1.9)}" fill="var(--pg)" opacity="${n(S.glow.v * 0.35)}"/>` : "";
      const last = chain[chain.length - 1], prev = chain[chain.length - 2], sa = Math.atan2(last.y - prev.y, last.x - prev.x) / DEG - 90;
      const thread = `<path class="ln thin" d="M${chain.map((p) => n(p.x) + " " + n(p.y)).join(" L")}"/><path class="fl" transform="translate(${n(last.x)} ${n(last.y)}) rotate(${n(sa)}) translate(0 3)" d="M0 -3.4 l1 2.2 2.4 .3 -1.8 1.6 .5 2.4 -2.1 -1.2 -2.1 1.2 .5 -2.4 -1.8 -1.6 2.4 -.3 z"/>`;
      const ps = 1 + planet.rz / 140, px = gm.cx + planet.rx, py = gm.cy + 5 + planet.rz * 0.3;
      const pl = `<g transform="translate(${n(px)} ${n(py)}) scale(${n(ps)})"><g transform="rotate(-16)"><ellipse class="tln" stroke-width="1.4" rx="8" ry="2.3"/></g><circle class="tln bd" r="4.6"/><circle class="tgl" r="4.6"/><g transform="rotate(-16)"><path class="tln" stroke-width="1.4" d="M-8 0 A8 2.3 0 0 0 8 0"/></g></g>`;
      const body = halo + `<path class="ln bd" d="${d}"/><path class="gl" d="${d}"/>` + faceSVG(fc[0], fc[1], { s, gap: 3.4, rot }) + thread;
      const front = planet.rz >= 0;
      return { shadow: shadow(gm.cx, me.y + R, 18), back: front ? "" : pl, rig: body, front: front ? pl : "" };
    },
    hit: (x, y) => Math.hypot(x - me.x, y - me.y) < R + 6,
    *message(bub) {
      face("wide", "o"); bit("oh", me.x, me.y - 34);
      const p = perchOf(bub); if (!p) return; const mid = (p.left + p.right) / 2; me.look.x = mid; me.look.y = p.y + 10; yield* wait(0.8);
      yield* floatTo(clamp(mid + (me.x < mid ? -30 : 30), 30, g.W - 30), p.y - R - 14, 8); // just above it, to see it S.glow.t = 1; face("happy", "smile"); yield* wait(2.2); S.glow.t = 0; face("open", "smile");
    },
    *typing() {
      face("wide", "smile"); yield* floatTo(90, g.GROUND - 60, 8);
      for (let tt = 0; tt < 3.6; tt += yield) { Lm.tx = 90 + Math.sin(tt * 4) * 12; me.look.x = 70; me.look.y = g.H + 20; }
      face("open", "smile");
    },
    *petted() {
      face("happy", "smile"); me.blush.t = 1; S.glow.t = 1; Lm.spin = 1.6; chain[chain.length - 1].px -= 5; bit("♡", me.x, me.y - 36);
      yield* wait(1.8); S.glow.t = 0; me.blush.t = 0; Lm.spin = 1; face("open", "smile");
    },
    grab() { Lm.mode = "float"; Lm.perchEl = null; face("wide", "o"); },
    drag(x, y) { hold.x = x; hold.y = y; },
    *droppedOn(bub) { // set down on a message: she settles on it and rocks there a little
      const p = perchOf(bub); if (!p) return;
      face("closed", "smile"); yield* settle(p, clamp(me.x, p.left + 26, p.right - 26));
      for (let tt = 0; tt < 4 && Lm.mode === "rock"; tt += yield) Lm.push = Math.sin(tt * 2.65) * 0.9;
      Lm.push = 0; face("open", "smile"); yield* floatTo(me.x, me.y - 40, 6);
    },
    *drop() { me.vx = clamp(me.vx * 0.6, -100, 100); me.vy = clamp(me.vy * 0.6, -100, 100); Lm.tx = me.x + me.vx * 0.6; Lm.ty = me.y - 24; face("open", "smile"); yield* wait(1.5); },
    /* ── Her ways: a dreamer, slow and soft ── */
    *goTo(x, y) { yield* floatTo(x, y - 10, 8); },
    *stuck(side) { // her breath on the glass, one soft knock, a yawn, and she falls asleep against the edge
      const edge = side < 0 ? 0 : g.W, y = clamp(me.y, 120, g.GROUND - 120);
      face("wide", "o"); yield* floatTo(edge - side * 30, y, 5);
      me.face = side; me.look.x = edge + side * 50; me.look.y = y; c.glass("fog", edge - side * 4, y); yield* wait(1);
      bit("toc…", me.x - side * 6, me.y - 36); c.glass("knock", edge - side * 3, y - 4); yield* wait(1.4);
      c.glass("fog", edge - side * 4, y + 6); face("closed", "o"); bit("aaah", me.x, me.y - 36); yield* wait(1);
      face("closed", "smile"); yield* floatTo(edge - side * 24, y + 14, 5);
      for (let i = 0; i < 3; i++) { bit("z", me.x - side * 14, me.y - 32); yield* wait(1); }
      face("wide", "o"); bit("!", me.x, me.y - 36); yield* wait(0.6); face("open", "smile"); yield* floatTo(edge - side * 100, y - 20, 8);
    },
    *prank(b) { // she brings night to one of their messages: it dims, a few stars on it
      const p0 = perchOf(b); if (!p0) return;
      face("open", "smile"); yield* floatTo((p0.left + p0.right) / 2, p0.y - R - 16, 8);
      bit("chut…", me.x, me.y - 36); S.glow.t = 1; yield* wait(0.9);
      c.prankOn(b, "night", 5); for (let i = 0; i < 4; i++) { bit(pick(["✧", "·", "✦"]), rnd(p0.left + 10, p0.right - 10), p0.y + rnd(6, 20)); yield* wait(0.35); }
      S.glow.t = 0; face("closed", "smile"); yield* wait(1); face("open", "smile"); yield* floatTo(me.x + rnd(-80, 80), me.y - 50, 8);
    },
    *caught() { // « oh ! », she thins to a sliver (hiding), « chut », and floats away
      face("wide", "o"); me.blush.t = 1; bit("oh !", me.x, me.y - 36); S.d.t = 16; yield* wait(1);
      face("closed", "smile"); bit("chut", me.x, me.y - 36); yield* floatTo(clamp(me.x + rnd(-150, 150), 40, g.W - 40), clamp(me.y - rnd(40, 90), 60, g.GROUND - 60), 10, 4);
      S.d.t = 8.5; me.blush.t = 0; face("open", "smile");
    },
    *play(o) { // a lullaby: over the other one, she rocks and hums, her little star swinging above it
      face("closed", "smile"); yield* floatTo(o.me.x, o.me.y - 70, 8); S.glow.t = 1;
      for (let i = 0; i < 3; i++) { Lm.tx = o.me.x + (i % 2 ? 14 : -14); bit("♪", me.x + rnd(-10, 10), me.y - 34); if (i === 1) o.reach("lullaby"); yield* wait(0.9); }
      S.glow.t = 0; face("happy", "smile"); yield* wait(1.5); face("open", "smile");
    },
    *playedWith(kind, from) {
      me.look.x = from.x; me.look.y = from.y; Lm.mode = "float"; Lm.perchEl = null; Lm.tx = me.x; Lm.ty = me.y;
      if (kind === "lullaby") { face("closed", "smile"); for (let i = 0; i < 3; i++) { bit("z", me.x + 14, me.y - 30); yield* wait(1); } face("open", "smile"); }
      else if (kind === "shower") { face("closed", "o"); S.d.t = 15; bit("brr", me.x, me.y - 34); yield* wait(1.4); S.d.t = 8.5; face("happy", "smile"); yield* wait(0.5); }
      else if (kind === "bounce") { face("happy", "laugh"); bit("wiii", me.x, me.y - 34); yield* floatTo(me.x, me.y - 90, 10, 3); yield* wait(0.4); }
      else if (kind === "letter") { face("wide", "o"); yield* wait(0.5); face("happy", "smile"); me.blush.t = 1; S.glow.t = 1; bit("♡", me.x, me.y - 36); yield* wait(1.3); me.blush.t = 0; S.glow.t = 0; }
      else { S.glow.t = 1; face("happy", "smile"); bit("✧", me.x, me.y - 34); yield* wait(1.3); S.glow.t = 0; }
      face("open", "smile");
    },
    tricks: (() => {
      const pickTheirs = () => { const l = c.theirs().filter((p) => p.y > 60 && p.y < g.GROUND - 60); return l.length ? pick(l) : null; };
      return {
        *night() { face("closed", "smile"); c.screen("night", 6); bit("bonne nuit…", me.x, me.y - 36); for (let i = 0; i < 3; i++) { yield* wait(1.4); bit("z", me.x + 14, me.y - 30); } face("open", "smile"); },
        *fullMoon() { face("happy", "smile"); S.glow.t = 1; c.screen("moon", 5); bit("✧", me.x, me.y - 36); yield* wait(4); S.glow.t = 0; face("open", "smile"); },
        *eclipse() { face("open", "o"); yield* c.onHeader("photo", "eclipse", 3.5, () => { S.d.t = 5.4; }); S.d.t = 8.5; face("happy", "smile"); },
        *float() { // their message, weightless for a moment
          const q = pickTheirs(); if (!q) return;
          yield* floatTo((q.left + q.right) / 2, q.y - R - 10, 8); face("happy", "smile"); bit("hop là", me.x, me.y - 34);
          c.mark(q.el, "cyb-float", 5); for (let t = 0; t < 4.5; t += yield) Lm.ty = (perchOf(q.el)?.y ?? q.y) - R - 18;
          face("open", "smile");
        },
        *rewrite() { // a word, written again in her dreamy hand
          const q = pickTheirs(); if (!q) return;
          yield* floatTo((q.left + q.right) / 2, q.y - R - 10, 8);
          const at = c.rewrite(q.el, "indie", 6); if (!at) return;
          face("closed", "smile"); yield* floatTo(at.x, at.y - R - 6, 6, 3); bit("✎", me.x, me.y - 34); yield* wait(2); face("open", "smile");
        },
      };
    })(),
    toyHue: 25,
    extent: [44, 22, 22],
  };
};
