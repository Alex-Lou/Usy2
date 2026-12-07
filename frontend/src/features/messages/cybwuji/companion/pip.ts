import { Spring, clamp, lerp, rnd, pick, n, DEG, type Make, type Gen, type Perch } from "./kit";
import { freeSpot, gapPath } from "./nav";

/*
   Pip, l'étoile qui ne tient pas en place: he flies (he steers, he does not slide), leaves sparks,
   does cartwheels on his points (a real roll: he pivots on one tip until the next one touches).
    */
export const make: Make = (c) => {
  const { g, me, hold, follow, face, wait, until, bit, fx, faceSVG, shadow, perchOf, landY, poke } = c;
  const R = 15, RI = 6.4;
  const S = { glow: new Spring(1, 40, 8), wob: new Spring(0, 70, 3) };
  const P: { mode: "fly" | "thrown" | "stand" | "roll" | "held"; tx: number; ty: number; max: number; rot: number; w: number; a: number; px: number; py: number; rdir: number; base: number; tips: number; surfEl: Element | null; balance: boolean; dizzy: number; bob: number } = { mode: "fly", tx: 200, ty: 300, max: 120, rot: 0, w: 0, a: 0, px: 0, py: 0, rdir: 1, base: 0, tips: 0, surfEl: null, balance: false, dizzy: 0, bob: 0 };
  me.x = 200; me.y = 300;
  const comet: { x: number; y: number; vx: number; vy: number; held: boolean; trail: [number, number][] } = { x: 290, y: 200, vx: -40, vy: 0, held: false, trail: [] };
  const clones: { x: number; y: number; tx: number; ty: number; s: number; o: number; fade: boolean; tw: number }[] = [], cons = { line: 0, lineT: 0 }; // his doubles, and the lines that join them into a constellation
  const surfY = () => perchOf(P.surfEl)?.y ?? g.GROUND;
  const near72 = (r: number, off = 0) => Math.round((r - off) / 72) * 72 + off;
  function burst(x: number, y: number, k = 8) {
    poke(x, y); for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2; fx("spark", x, y, Math.cos(a) * 70, Math.sin(a) * 70, 0.6, rnd(0.7, 1.1)); } }
  function* flyTo(x: number, y: number, max = 140, tol = 5): Gen { P.mode = "fly"; P.surfEl = null; P.balance = false; P.tx = clamp(x, 18, g.W - 18); P.ty = clamp(y, 18, g.GROUND - 16); P.max = max; yield* until(() => Math.hypot(me.x - P.tx, me.y - P.ty) < tol && Math.hypot(me.vx, me.vy) < 40, 6); }
  function* landOn(p: Perch | null, x: number, balance = false): Gen {
    const sy = () => (p ? perchOf(p.el)?.y ?? g.GROUND : g.GROUND);
    yield* flyTo(x, sy() - R - 26, 160); yield* flyTo(x, sy() - (balance ? R : R * 0.81), 50, 2);
    P.mode = "stand"; P.surfEl = p ? p.el : null; P.balance = balance;
  }
  function* chase(): Gen { P.mode = "fly"; P.max = 330; yield* until(() => { P.tx = comet.x; P.ty = comet.y; return Math.hypot(comet.x - me.x, comet.y - me.y) < 15; }, 5); comet.held = true; burst(comet.x, comet.y, 6); }
  const BH: Record<string, () => Gen> = {
    *zigzag() { // down (or up) the conversation through the gaps beside the bubbles, one side then the other
      face("wide", "smile");
      const down = me.y < g.H / 2, path = gapPath(g, me.y, down ? g.GROUND - 30 : 40);
      for (const [x, y] of path) yield* flyTo(x, y, 300, 16);
      face("happy", "smile"); yield* flyTo(...freeSpot(g, 40, g.GROUND - 60), 160, 10); face("open", "smile");
    },
    *dart() { face("wide", "smile"); for (let i = 0; i < 4; i++) { yield* flyTo(...freeSpot(g, 40, g.GROUND - 60), 380, 14); yield* wait(rnd(0.05, 0.3)); } face("happy", "smile"); yield* wait(0.6); face("open", "smile"); },
    *loop() {
      face("happy", "laugh"); yield* flyTo(clamp(me.x, 70, g.W - 70), clamp(me.y, 110, g.GROUND - 60), 160, 10);
      const cx = me.x, cy = me.y - 38, dir = me.face || 1; P.max = 600;
      for (let tt = 0; tt < 1.3; tt += yield) { const a = (tt / 1.3) * Math.PI * 2; P.tx = cx + Math.sin(a) * 38 * dir; P.ty = cy + Math.cos(a) * 38; }
      P.w = dir * 500; P.tx = me.x; P.ty = me.y; yield* wait(0.7); face("open", "smile");
    },
    *roll() {
      face("happy", "laugh");
      const ps = g.PR.filter((p) => p.right - p.left > 130 && p.y > 60), p = Math.random() < 0.5 && ps.length ? pick(ps) : null;
      const L0 = p ? p.left + 22 : 40, L1 = p ? p.right - 22 : g.W - 40;
      yield* landOn(p, clamp(me.x, L0, L1));
      P.rdir = me.x < (L0 + L1) / 2 ? 1 : -1; me.face = P.rdir; yield* wait(0.35);
      P.a = (P.rdir > 0 ? 54 : 126) * DEG; P.px = me.x + R * Math.cos(P.a); P.py = me.y + R * Math.sin(P.a); P.base = near72(P.rot) - (P.a / DEG + 90); P.tips = 0; P.mode = "roll";
      yield* until(() => P.mode !== "roll" || P.tips >= 6, 5);
      if (P.mode === "roll") P.mode = "stand";
      P.dizzy = 1.4; yield* wait(1.7); face("happy", "smile"); yield* flyTo(me.x, me.y - 40, 90); face("open", "smile");
    },
    *balance() {
      const ps = g.PR.filter((p) => p.right - p.left > 60 && p.y > 50); if (!ps.length) return yield* BH.dart();
      const p = pick(ps); face("wide", "smile"); yield* landOn(p, rnd(p.left + 20, p.right - 20), true);
      face("happy", "smile"); burst(me.x, me.y - 6); bit("ta-da", me.x, me.y - 42);
      for (let i = 0; i < 6; i++) { S.wob.kick(rnd(-70, 70)); yield* wait(0.5); }
      yield* flyTo(me.x, me.y - 40, 120); face("open", "smile");
    },
    *comet() {
      face("wide", "smile");
      if (!comet.held) yield* chase();
      for (let k = 0; k < 3; k++) {
        yield* wait(0.3); comet.held = false; comet.vx = (me.x < g.W / 2 ? 1 : -1) * rnd(200, 300); comet.vy = -rnd(160, 260); P.w = 400 * Math.sign(comet.vx); face("happy", "laugh"); yield* wait(0.25); face("wide", "smile");
        yield* chase(); face("happy", "laugh");
      }
      P.tx = me.x; P.ty = me.y; yield* wait(0.6); face("open", "smile");
    },
    *constellation() {
      face("happy", "smile");
      yield* flyTo(clamp(me.x, 90, g.W - 90), clamp(me.y, 130, g.GROUND - 150), 170, 8);
      P.tx = me.x; P.ty = me.y;
      const shape = pick([[[-48, -14], [-26, -42], [20, -34], [50, -2], [26, 30]], [[-52, 18], [-30, -22], [0, -46], [32, -20], [54, 20]], [[-44, 26], [-50, -16], [-12, -40], [30, -30], [46, 12]]]);
      P.w = 720; burst(me.x, me.y, 10);
      for (const [dx, dy] of shape) { clones.push({ x: me.x, y: me.y, tx: clamp(me.x + dx, 16, g.W - 16), ty: me.y + dy, s: 0.25, o: 1, fade: false, tw: rnd(0, 6) }); yield* wait(0.12); }
      yield* wait(0.6); cons.lineT = 1; yield* wait(2.4);
      cons.lineT = 0;
      for (const c of [...clones].reverse()) { c.fade = true; for (let i = 0; i < 4; i++) fx("spark", c.x, c.y, rnd(-30, 30), rnd(-30, 30), 0.7, 0.6); yield* wait(0.3); }
      yield* until(() => !clones.length, 2); face("open", "smile");
    },
    *twinkle() { face("happy", "smile"); P.mode = "fly"; P.tx = me.x; P.ty = me.y; for (let i = 0; i < 3; i++) { S.glow.t = 2; burst(me.x, me.y, 6); yield* wait(0.3); S.glow.t = 1; yield* wait(0.45); } face("open", "smile"); },
    *sleep() {
      yield* landOn(null, clamp(me.x, 40, g.W - 40)); face("closed", "flat"); S.glow.t = 0.2;
      for (let t = 0; t < 22; t += yield) if (Math.random() < 0.012) fx("spark", me.x + me.face * 10, me.y - 20, rnd(5, 15), -20, 1.2, 0.8);
      S.glow.t = 1; face("open", "smile"); yield* flyTo(me.x, me.y - 40, 80);
    },
  };
  return {
    life: [["dart", 2.4], ["zigzag", 2], ["loop", 1.6], ["roll", 2], ["balance", 1.6], ["comet", 2.4], ["constellation", 1.6], ["twinkle", 1]], B: BH,
    calm() { S.glow.t = 1; cons.lineT = 0; for (const c of clones) c.fade = true; if (P.mode === "roll") P.mode = "stand"; },
    step(dt, t) {
      S.glow.step(dt); S.wob.step(dt);
      const sp = Math.hypot(me.vx, me.vy);
      if (me.held) { follow(dt, 260, 26); P.rot += P.w * dt; P.w *= Math.pow(0.3, dt); P.bob = 0; }
      else if (P.mode === "fly") { // he steers: he wants a speed toward his target, and turns his velocity to it
        const dx = P.tx - me.x, dy = P.ty - me.y, d = Math.hypot(dx, dy) || 1, want = Math.min(P.max, d * 3.4);
        const wx = (dx / d) * want - me.vx, wy = (dy / d) * want - me.vy, wl = Math.hypot(wx, wy) || 1, acc = Math.min(wl * 7, 1600);
        me.vx += (wx / wl) * acc * dt; me.vy += (wy / wl) * acc * dt; me.x += me.vx * dt; me.y += me.vy * dt;
        P.rot += P.w * dt; P.w *= Math.pow(0.3, dt); if (Math.abs(P.w) < 60) P.rot = lerp(P.rot, near72(P.rot), 0.08);
        P.bob = Math.sin(t * 2.6) * 2.4 * (1 - clamp(sp / 60, 0, 1));
        if (Math.abs(me.vx) > 25) me.face = Math.sign(me.vx);
      } else if (P.mode === "thrown") { // thrown: he bounces everywhere, spinning
        const py = me.y; me.vy += 700 * dt; me.x += me.vx * dt; me.y += me.vy * dt; P.rot += P.w * dt; P.bob = 0;
        if (me.x < R) { me.x = R; me.vx = Math.abs(me.vx) * 0.6; P.w *= -0.8; } if (me.x > g.W - R) { me.x = g.W - R; me.vx = -Math.abs(me.vx) * 0.6; P.w *= -0.8; }
        if (me.y < R) { me.y = R; me.vy = Math.abs(me.vy) * 0.5; }
        const s = landY(me.x, py, me.y, R * 0.81);
        if (s && me.vy > 0) {
          me.y = s.y - R * 0.81;
          if (me.vy > 120) { me.vy *= -0.5; me.vx *= 0.7; P.w = me.vx * 4; for (let i = 0; i < 4; i++) fx("spark", me.x, s.y, rnd(-60, 60), -rnd(20, 80), 0.5, 0.8); }
          else { P.mode = "fly"; P.tx = me.x; P.ty = me.y - 34; P.max = 60; me.vy = 0; P.dizzy = 1.6; }
        }
      } else if (P.mode === "stand") {
        if (P.surfEl && !perchOf(P.surfEl)) { P.surfEl = null; P.mode = "thrown"; }
        P.rot = lerp(P.rot, near72(P.rot, P.balance ? 36 : 0) + S.wob.v, 0.25); me.y = lerp(me.y, surfY() - (P.balance ? R : R * 0.81), 0.4); me.vx = me.vy = 0; P.bob = 0;
      } else if (P.mode === "roll") { // pivoting on the tip that touches; the next tip down becomes the pivot
        P.a += P.rdir * 6.2 * dt; P.py = surfY();
        const cx = P.px - R * Math.cos(P.a);
        if (P.rdir > 0 && P.a > 126 * DEG) { P.px = cx + R * Math.cos(P.a - 72 * DEG); P.a -= 72 * DEG; P.base += 72; P.tips++; }
        if (P.rdir < 0 && P.a < 54 * DEG) { P.px = cx + R * Math.cos(P.a + 72 * DEG); P.a += 72 * DEG; P.base -= 72; P.tips++; }
        me.x = P.px - R * Math.cos(P.a); me.y = P.py - R * Math.sin(P.a); P.rot = P.a / DEG + 90 + P.base; me.vx = P.rdir * 6.2 * R * 0.8; me.vy = 0;
        const q = perchOf(P.surfEl);
        if (P.surfEl && (!q || P.px < q.left || P.px > q.right)) { P.mode = "thrown"; me.vx = P.rdir * 80; me.vy = -40; P.w = P.rdir * 300; P.surfEl = null; }
        else if (me.x < R + 4 || me.x > g.W - R - 4) P.mode = "stand";
      }
      if (P.dizzy > 0) { P.dizzy -= dt; me.eyes = "dizzy"; } else if (me.eyes === "dizzy") me.eyes = "open";
      if (comet.held) { const a = (P.rot - 90) * DEG; comet.x = me.x + Math.cos(a) * (R + 3); comet.y = me.y + P.bob + Math.sin(a) * (R + 3); }
      else {
        const py = comet.y; comet.vy += 260 * dt; comet.vx *= Math.pow(0.9, dt); comet.x += comet.vx * dt; comet.y += comet.vy * dt;
        if (comet.x < 5) { comet.x = 5; comet.vx = Math.abs(comet.vx) * 0.8; } if (comet.x > g.W - 5) { comet.x = g.W - 5; comet.vx = -Math.abs(comet.vx) * 0.8; } if (comet.y < 5) { comet.y = 5; comet.vy = Math.abs(comet.vy) * 0.8; }
        const s = landY(comet.x, py, comet.y, 3.5); if (s && comet.vy > 0) { comet.y = s.y - 3.5; comet.vy = comet.vy > 60 ? -comet.vy * 0.72 : 0; comet.vx *= 0.9; }
      }
      for (let i = clones.length - 1; i >= 0; i--) { // the doubles glide to their place, twinkle, and go out softly
        const c = clones[i]; c.x = lerp(c.x, c.tx, 0.09); c.y = lerp(c.y, c.ty + Math.sin(t * 1.8 + c.tw) * 1.5, 0.09);
        if (c.fade) { c.o -= dt * 1.6; c.s *= Math.pow(0.4, dt); if (c.o <= 0) clones.splice(i, 1); } else c.s = lerp(c.s, 0.62, 0.08);
      }
      cons.line = lerp(cons.line, cons.lineT, 0.06);
      comet.trail.unshift([comet.x, comet.y]); if (comet.trail.length > 12) comet.trail.pop();
      if (sp > 160 && Math.random() < 0.7) fx("spark", me.x - me.vx * 0.04 + rnd(-4, 4), me.y - me.vy * 0.04 + rnd(-4, 4), rnd(-10, 10), rnd(-10, 10), 0.5, rnd(0.6, 1));
    },
    draw() {
      const sp = Math.hypot(me.vx, me.vy), st = me.held || P.mode === "fly" || P.mode === "thrown" ? clamp(sp / 600, 0, 0.32) : 0, va = Math.atan2(me.vy, me.vx) / DEG;
      const y = me.y + P.bob, rot = P.rot + (P.mode === "fly" ? clamp(me.vx * 0.06, -20, 20) : 0);
      let d = ""; for (let i = 0; i < 10; i++) { const a = (rot - 90 + i * 36) * DEG, r = i % 2 ? RI : R; d += (i ? "L" : "M") + n(Math.cos(a) * r) + " " + n(Math.sin(a) * r); } d += "Z";
      const faceRot = Math.sin(((((rot % 72) + 72) % 72) / 72) * Math.PI * 2) * 12, glow = S.glow.v;
      const halo = glow > 1.02 ? `<circle r="${n(R * 1.5)}" fill="var(--pg)" opacity="${n(clamp((glow - 1) * 0.5, 0, 0.5))}"/>` : "";
      const body = `<g transform="translate(${n(me.x)} ${n(y)}) rotate(${n(va)}) scale(${n(1 + st)} ${n(1 - st * 0.5)}) rotate(${n(-va)})">${halo}<path class="ln bd" d="${d}"/><path class="gl" d="${d}"/>${faceSVG(0, 0.5, { s: 0.95, gap: 3.6, rot: faceRot, ref: [me.x, y] })}</g>`;
      const cs = comet.trail.map(([x, yy], i) => `<circle class="tfl" cx="${n(x)}" cy="${n(yy)}" r="${n(3.2 * (1 - i / 12))}" opacity="${n(0.5 * (1 - i / 12))}"/>`).join("") + `<circle class="tln bd" cx="${n(comet.x)}" cy="${n(comet.y)}" r="3.6"/><circle class="tgl" cx="${n(comet.x)}" cy="${n(comet.y)}" r="3.6"/>`;
      const starD = (k: number) => { let q = ""; for (let i = 0; i < 10; i++) { const a = (-90 + i * 36) * DEG, r = (i % 2 ? RI : R) * k; q += (i ? "L" : "M") + n(Math.cos(a) * r) + " " + n(Math.sin(a) * r); } return q + "Z"; };
      const lines = cons.line > 0.02 && clones.length ? `<path class="ln thin" stroke-dasharray="2 3" opacity="${n(cons.line * 0.7)}" d="M${n(me.x)} ${n(y)} ${clones.map((c) => `L${n(c.x)} ${n(c.y)}`).join(" ")}"/>` : "";
      const twins = clones.map((c) => { const tw = 0.75 + 0.25 * Math.sin(g.T * 3 + c.tw), q = starD(c.s); return `<g opacity="${n(Math.max(0, c.o) * tw)}" transform="translate(${n(c.x)} ${n(c.y)}) rotate(${n(Math.sin(g.T + c.tw) * 8)})"><path class="ln bd" d="${q}"/><path class="gl" d="${q}"/>${faceSVG(0, 0.5 * c.s, { s: 0.95 * c.s, gap: 3.6, ref: [c.x, c.y] })}</g>`; }).join("");
      return { shadow: shadow(me.x, me.y + R * 0.8, 13), back: (comet.held ? "" : cs) + lines + twins, rig: `<g opacity="${n(clamp(0.45 + 0.55 * glow, 0.45, 1))}">${body}</g>`, front: comet.held ? cs : "" };
    },
    hit: (x, y) => Math.hypot(x - me.x, y - me.y) < R + 9,
    *message(bub) {
      face("wide", "o");
      const p0 = perchOf(bub); if (!p0) return;
      yield* flyTo(p0.left - 18, (p0.y + p0.bottom) / 2, 380, 16);
      P.max = 700;
      for (let tt = 0; tt < 2.4; tt += yield) { const q = perchOf(bub); if (!q) break; const a = Math.PI + (tt / 1.2) * Math.PI * 2; P.tx = clamp((q.left + q.right) / 2 + Math.cos(a) * ((q.right - q.left) / 2 + 18), 14, g.W - 14); P.ty = (q.y + q.bottom) / 2 + Math.sin(a) * ((q.bottom - q.y) / 2 + 16); }
      const q = perchOf(bub); if (!q) return;
      face("happy", "laugh"); yield* landOn(q, clamp(me.x, q.left + 16, q.right - 16), true); burst(me.x, me.y - 6); bit("ta-da", me.x, me.y - 42); yield* wait(2); face("open", "smile");
    },
    *typing() {
      face("wide", "smile"); yield* flyTo(80, g.GROUND - 46, 220, 10);
      for (let tt = 0; tt < 3.4; tt += yield) { P.tx = 80; P.ty = g.GROUND - 46 - Math.abs(Math.sin(tt * 7)) * 8; P.max = 300; P.w = 120; me.look.x = 70; me.look.y = g.H + 30; }
      P.w = 0; face("open", "smile");
    },
    *petted() {
      face("happy", "laugh"); P.w = (me.face || 1) * 900; burst(me.x, me.y, 10); me.blush.t = 1;
      if (P.mode === "stand") { P.mode = "fly"; P.tx = me.x; P.ty = me.y - 20; }
      yield* wait(1.3); me.blush.t = 0; face("open", "smile");
    },
    grab() { P.mode = "held"; face("wide", "o"); },
    drag(x, y) { hold.x = x; hold.y = y; },
    *droppedOn(bub) { // set down on a message: he stands on it on one point, « ta-da »
      const p = perchOf(bub); if (!p) return;
      face("happy", "laugh"); yield* landOn(p, clamp(me.x, p.left + 16, p.right - 16), true); burst(me.x, me.y - 6); bit("ta-da", me.x, me.y - 42); yield* wait(1.5); face("open", "smile");
    },
    *drop() { P.mode = "thrown"; me.vx = clamp(me.vx, -700, 700); me.vy = clamp(me.vy, -700, 700); P.w = me.vx * 1.5; yield* until(() => P.mode === "fly", 6); yield* wait(1.6); face("open", "smile"); },
    /* ── His ways: a spark of a star, quick and proud ── */
    *goTo(x, y) { yield* flyTo(x, y, 260, 10); },
    *stuck(side) { // he darts at the edge, bonk, again, boing; presses a point to the glass, sighs, slides down; « bon… »
      const edge = side < 0 ? 0 : g.W, y = clamp(me.y, 120, g.GROUND - 120);
      face("wide", "smile"); yield* flyTo(edge - side * 70, y, 220, 10);
      for (const word of ["bonk", "boing"]) {
        P.max = 700; P.tx = edge - side * 15; P.ty = y; face("wide", "laugh");
        yield* until(() => Math.abs(me.x - (edge - side * 15)) < 8, 2);
        c.glass("knock", edge - side * 3, me.y); poke(me.x, me.y); bit(word, me.x - side * 18, me.y - 34);
        me.vx = -side * 260; P.w = -side * 900; P.dizzy = 1.1; me.mouth = "o"; yield* wait(1.1);
        yield* flyTo(edge - side * 60, y, 160, 8);
      }
      face("open", "o"); yield* flyTo(edge - side * 16, y, 80, 3); P.rot = near72(P.rot, side < 0 ? -90 + 72 : 90 - 72);
      c.glass("fog", edge - side * 4, me.y);
      for (let i = 0; i < 3; i++) { c.glass("knock", edge - side * 3, me.y - 6); bit("tic", me.x - side * 16, me.y - 30); S.wob.kick(-side * 60); yield* wait(0.45); }
      face("closed", "sad"); S.glow.t = 0.5; bit("…", me.x, me.y - 36); yield* wait(1);
      yield* flyTo(edge - side * 18, g.GROUND - 40, 35, 6); bit("pfff", me.x - side * 14, me.y - 32); yield* wait(0.8);
      S.glow.t = 1; face("happy", "smile"); bit("bon…", me.x, me.y - 36); yield* wait(0.6); yield* BH.twinkle();
    },
    *prank(b) { // he sprinkles stardust on one of their messages: it sparkles and changes colour
      const p0 = perchOf(b); if (!p0) return;
      face("wide", "laugh"); yield* flyTo((p0.left + p0.right) / 2, p0.y - 30, 260, 10);
      P.w = 700; face("happy", "laugh");
      for (let t = 0; t < 1.6; t += yield) { const q = perchOf(b); if (!q) return; P.tx = (q.left + q.right) / 2 + Math.sin(t * 6) * ((q.right - q.left) / 2 - 10); P.ty = q.y - 26; P.max = 320; if (Math.random() < 0.6) fx("spark", me.x, me.y + 6, rnd(-20, 20), rnd(40, 90), 0.7, rnd(0.6, 1)); }
      c.prankOn(b, "spark", 5); bit("✨", me.x, me.y - 34); poke(me.x, me.y);
      yield* flyTo(me.x + rnd(-60, 60), me.y - 40, 160, 10); face("open", "smile"); me.look.x = rnd(0, g.W); me.look.y = 0; yield* wait(1.2); // (innocent)
    },
    *caught() { // he freezes, blushes, « oups », and darts away giggling
      P.w = 0; P.mode = "fly"; P.tx = me.x; P.ty = me.y; face("wide", "o"); me.blush.t = 1; bit("oups", me.x, me.y - 36); yield* wait(0.7);
      face("happy", "laugh"); bit("hihi", me.x, me.y - 36); yield* flyTo(...freeSpot(g, 60, g.GROUND - 80), 420, 14); me.blush.t = 0; face("open", "smile");
    },
    *play(o) { // round the other one in a spiral of sparks, then a constellation of the two
      face("happy", "laugh"); P.max = 420;
      for (let t = 0; t < 1.8; t += yield) { const a = t * 6; P.tx = o.me.x + Math.cos(a) * 40; P.ty = o.me.y - 14 + Math.sin(a) * 24; if (Math.random() < 0.5) fx("spark", me.x, me.y, rnd(-30, 30), rnd(-30, 30), 0.6, 0.8); }
      o.reach("sparkle"); burst(o.me.x, o.me.y - 12, 12);
      yield* BH.constellation();
    },
    *playedWith(kind, from) {
      me.look.x = from.x; me.look.y = from.y; P.mode = "fly"; P.tx = me.x; P.ty = me.y;
      if (kind === "lullaby") { face("closed", "smile"); S.glow.t = 0.3; for (let i = 0; i < 3; i++) { bit("z", me.x + 10, me.y - 30); yield* wait(1); } S.glow.t = 1; face("wide", "o"); bit("!", me.x, me.y - 34); yield* wait(0.5); }
      else if (kind === "shower") { face("closed", "sad"); S.glow.t = 0.4; bit("pschh", me.x, me.y - 34); yield* wait(1.2); P.w = 1400; S.glow.t = 1; for (let i = 0; i < 8; i++) fx("dot", me.x, me.y, rnd(-120, 120), rnd(-120, 40), 0.6, 1); bit("brr", me.x, me.y - 34); yield* wait(0.8); }
      else if (kind === "bounce") { P.mode = "thrown"; me.vy = -560; me.vx = rnd(-40, 40); P.w = 900; face("happy", "laugh"); bit("wiii", me.x, me.y - 36); yield* until(() => P.mode === "fly", 4); }
      else if (kind === "letter") { face("wide", "o"); bit("✉", me.x, me.y - 34); yield* wait(0.8); face("happy", "smile"); me.blush.t = 1; bit("♡", me.x, me.y - 36); yield* wait(1.2); me.blush.t = 0; }
      else { face("happy", "laugh"); yield* BH.twinkle(); }
      face("open", "smile");
    },
    tricks: (() => {
      const pickTheirs = () => { const l = c.theirs().filter((p) => p.y > 60 && p.y < g.GROUND - 60); return l.length ? pick(l) : null; };
      return {
        *photo() { face("happy", "laugh"); yield* c.onHeader("photo", "sit", 3.5, () => { P.w = 600; me.blush.t = 1; }); me.blush.t = 0; face("open", "smile"); },
        *rewrite() { // he scribbles a word out, and writes it again his way, starry
          const q = pickTheirs(); if (!q) return;
          yield* flyTo((q.left + q.right) / 2, q.y - 24, 260, 10);
          const at = c.rewrite(q.el, "caveat", 6); if (!at) return;
          face("happy", "laugh"); P.max = 420;
          for (let t = 0; t < 1.2; t += yield) { P.tx = at.x + Math.sin(t * 14) * 16; P.ty = at.y - 6 + Math.cos(t * 9) * 5; if (Math.random() < 0.5) fx("spark", me.x, me.y, rnd(-20, 20), rnd(10, 50), 0.5, 0.7); }
          bit("✦", me.x, me.y - 30); yield* flyTo(me.x + rnd(-50, 50), me.y - 40, 160, 10); face("open", "smile");
        },
        *shootingStar() { // across the whole screen, a trail of sparks: « un vœu ! »
          const fromLeft = Math.random() < 0.5, y0 = rnd(70, 160);
          yield* flyTo(fromLeft ? 30 : g.W - 30, y0, 300, 12); face("wide", "laugh"); P.max = 900; P.w = 900;
          P.tx = fromLeft ? g.W - 30 : 30; P.ty = y0 + rnd(120, 220);
          for (let t = 0; t < 1.4 && Math.hypot(me.x - P.tx, me.y - P.ty) > 20; t += yield) for (let i = 0; i < 2; i++) fx("spark", me.x + rnd(-4, 4), me.y + rnd(-4, 4), rnd(-15, 15), rnd(-15, 15), 0.9, rnd(0.6, 1.1));
          bit("un vœu !", me.x, me.y - 34); face("happy", "smile"); yield* wait(1); face("open", "smile");
        },
        *constellation() { // he joins their messages one to the next, dotted lines, like stars
          const ps = c.theirs().filter((p) => p.y > 40 && p.y < g.GROUND - 40).slice(0, 4); if (ps.length < 2) return;
          face("happy", "smile"); let prev: [number, number] | null = null;
          for (const q of ps) { const pt: [number, number] = [(q.left + q.right) / 2, q.y - 4]; yield* flyTo(pt[0], pt[1] - 16, 300, 10); burst(pt[0], pt[1], 5); if (prev) c.glass("line", prev[0], prev[1], pt[0], pt[1]); prev = pt; }
          bit("ta-da", me.x, me.y - 34); yield* wait(1); face("open", "smile");
        },
      };
    })(),
    toyHue: 190,
    extent: [34, 17, 17],
  };
};
