import { Spring, clamp, rnd, pick, n, type Make, type Gen } from "./kit";
import { freeSpot, gapPath } from "./nav";

/*
   Nuage, le timide: puffs on springs around his heart (they lag and jiggle when he moves), the wind
   that carries him. His weather is his mood: rain when blue, a rainbow when happy, thunder if shaken.
    */
export const make: Make = (c) => {
  const { g, me, hold, follow, face, wait, until, bit, fx, faceSVG, shadow, perchOf, landY } = c;
  const PUFF = [[-15, 3, 8.5], [-7, -5, 10], [5, -8, 11], [15, -1, 9.5], [17, 6, 7], [-17, 8, 6.5], [-6, 7, 8.5], [6, 7, 8.5]];
  const puffs = PUFF.map(([ox, oy, r], i) => ({ ox, oy, r, dx: 0, dy: 0, vx: 0, vy: 0, m: 0.5 + ((i * 37) % 10) / 14 }));
  const S = { puff: new Spring(1, 70, 7), spread: new Spring(1, 20, 7), fade: new Spring(1, 20, 7), bow: new Spring(0, 20, 6), sad: new Spring(0, 20, 7), sq: new Spring(0, 160, 10) };
  const Nu = { tx: 210, ty: 230, max: 45, rain: 0, juggle: false, seed: rnd(0, 9), shake: 0, angry: false };
  me.x = 210; me.y = 230; me.look = { x: 200, y: 300 };
  const drop = { x: 0, y: 0, vx: 0, vy: 0, alive: false, sq: new Spring(0, 220, 9), n: 0 };
  function* driftTo(x: number, y: number, max = 45, tol = 6, lim = 12): Gen { Nu.tx = clamp(x, 30, g.W - 30); Nu.ty = clamp(y, 26, g.GROUND - 22); Nu.max = max; yield* until(() => Math.hypot(me.x - Nu.tx, me.y - Nu.ty) < tol, lim); }
  function* hideBehind(bub: Element): Gen { // behind a bubble (they are in front of him), then a peek over its top edge
    let p = perchOf(bub); if (!p) return;
    const x = clamp(rnd(p.left + 30, p.right - 30), 30, g.W - 30);
    yield* driftTo(x, p.y + 26, 70, 6); face("wide", "o"); yield* wait(0.6);
    for (let k = 0; k < 2; k++) {
      p = perchOf(bub); if (!p) return;       yield* driftTo(x + (k ? 18 : -18), p.y - 2, 30, 2.5, 4); me.look.x = me.x + (k ? 80 : -80); me.look.y = me.y; yield* wait(1); me.look.x = me.x - (k ? 80 : -80); yield* wait(0.8);
      p = perchOf(bub); if (!p) return; yield* driftTo(me.x, p.y + 24, 40, 3, 3); yield* wait(0.5);
    }
    p = perchOf(bub); if (!p) return; face("happy", "laugh"); yield* driftTo(me.x, p.y - 28, 90, 4, 3); bit("coucou", me.x, me.y - 36); yield* wait(1.2); face("open", "smile");
  }
  const BH: Record<string, () => Gen> = {
    *drift() { face("open", "smile"); const [tx, ty] = freeSpot(g, 50, g.GROUND - 80), sp = rnd(30, 50); for (const [x, y] of gapPath(g, me.y, ty).slice(0, 3)) yield* driftTo(x, y, sp, 14, 6); yield* driftTo(tx, ty, sp); me.look.x = me.x + rnd(-80, 80); me.look.y = me.y + rnd(-40, 60); yield* wait(rnd(1, 2.5)); },
    *hide() { const ps = g.PR.filter((p) => p.right - p.left > 90 && p.y > 40 && p.y < g.GROUND - 60); if (!ps.length) return yield* BH.drift(); yield* hideBehind(pick(ps).el); },
    *rain() {
      face("closed", "sad"); S.sad.t = 1; S.puff.t = 0.94; Nu.rain = 1; yield* wait(4); Nu.rain = 0; S.sad.t = 0; S.puff.t = 1;
      face("happy", "laugh"); S.bow.t = 1; yield* wait(3); S.bow.t = 0; face("open", "smile");
    },
    *juggle() {
      face("wide", "smile"); yield* driftTo(clamp(me.x, 60, g.W - 60), clamp(me.y, 150, g.GROUND - 150), 60);
      Object.assign(drop, { alive: true, x: me.x, y: me.y - 14, vx: 0, vy: -320, n: 0 }); Nu.juggle = true; Nu.max = 140; const ty = me.y;
      for (let tt = 0; tt < 7 && drop.alive && drop.n < 5; tt += yield) { Nu.tx = drop.x; Nu.ty = ty; me.look.x = drop.x; me.look.y = drop.y; }
      Nu.juggle = false; face("happy", "laugh"); Nu.tx = me.x + me.face * 40;
      for (let tt = 0; tt < 2.5 && drop.alive; tt += yield) { me.look.x = drop.x; me.look.y = drop.y; }
      yield* wait(0.6); face("open", "smile"); Nu.max = 45;
    },
    *puff() { face("wide", "o"); S.puff.t = 1.3; yield* wait(1.3); S.puff.t = 1; face("happy", "smile"); for (let i = 0; i < 5; i++) fx("dot", me.x + me.face * 22, me.y + rnd(-6, 6), me.face * rnd(60, 110), rnd(-10, 10), 0.6, 1.2); bit("pfff", me.x + me.face * 30, me.y - 18); yield* wait(0.8); face("open", "smile"); },
    *sleep() {
      face("closed", "flat"); yield* driftTo(clamp(me.x, 40, g.W - 40), g.GROUND - 22, 30); S.spread.t = 1.3; S.fade.t = 0.55;
      for (let tt = 0; tt < 20; tt += yield) if (Math.random() < 0.012) bit("z", me.x + 20, me.y - 26);
      S.spread.t = 1; S.fade.t = 1; face("open", "smile"); yield* driftTo(me.x, me.y - 50, 40);
    },
  };
  const springs = Object.values(S); // (once: not a new list each image)
  return {
    life: [["drift", 4], ["hide", 2.2], ["rain", 1.4], ["juggle", 2], ["puff", 1.2]], B: BH,
    calm() { Nu.rain = 0; Nu.juggle = false; Nu.max = 45; S.bow.t = 0; S.sad.t = 0; S.puff.t = 1; S.spread.t = 1; S.fade.t = 1; me.blush.t = 0; },
    step(dt, t) {
      for (const s of springs) s.step(dt); drop.sq.step(dt);
      const vx0 = me.vx, vy0 = me.vy;
      if (me.held) follow(dt, 110, 17);
      else { // the wind carries him; he only nudges where he goes
        const wx = Math.sin(t * 0.5 + Nu.seed) * 7, wy = Math.sin(t * 0.8 + Nu.seed * 2) * 3;
        const ax = (Nu.tx + wx - me.x) * 1.4 - me.vx * 1.8, ay = (Nu.ty + wy - me.y) * 1.4 - me.vy * 1.8;
        me.vx += ax * dt; me.vy += ay * dt; const sp = Math.hypot(me.vx, me.vy); if (sp > Nu.max) { me.vx *= Nu.max / sp; me.vy *= Nu.max / sp; }
        me.x += me.vx * dt; me.y += me.vy * dt;
        if (Math.abs(me.vx) > 8) me.face = Math.sign(me.vx);
      }
      const ax = clamp((me.vx - vx0) / dt, -1500, 1500), ay = clamp((me.vy - vy0) / dt, -1500, 1500);
      for (const p of puffs) { p.vx += (-70 * p.dx - 8 * p.vx - ax * 0.3 * p.m) * dt; p.vy += (-70 * p.dy - 8 * p.vy - ay * 0.3 * p.m) * dt; p.dx = clamp(p.dx, -7, 7); p.dy = clamp(p.dy, -7, 7); p.dx += p.vx * dt; p.dy += p.vy * dt; }
      if (Nu.rain > 0 && Math.random() < Nu.rain * 0.9) fx("rain", me.x + rnd(-15, 15), me.y + 12, me.vx * 0.3, 160, 2, 1);
      if (drop.alive) { // his drop: it bounces (on him when he juggles), splashes if it falls from too high
        const py = drop.y; drop.vy += 800 * dt; drop.x += drop.vx * dt; drop.y += drop.vy * dt;
        if (drop.x < 6) { drop.x = 6; drop.vx = Math.abs(drop.vx) * 0.6; } if (drop.x > g.W - 6) { drop.x = g.W - 6; drop.vx = -Math.abs(drop.vx) * 0.6; }
        const top = me.y - 13 * S.puff.v;
        if (Nu.juggle && drop.vy > 0 && Math.abs(drop.x - me.x) < 20 && py <= top + 4 && drop.y >= top - 1) { drop.y = top - 1; drop.vy = -rnd(330, 380); drop.vx = (me.x - drop.x) * 1.2 + rnd(-25, 25); S.sq.kick(90); drop.sq.kick(120); drop.n++; }
        const s = landY(drop.x, py, drop.y, 0);
        if (s && drop.vy > 0) {
          if (drop.vy > 520) { for (let i = 0; i < 6; i++) fx("splash", drop.x, s.y - 1, rnd(-70, 70), -rnd(60, 160), 0.6, 1.2); drop.alive = false; }
          else { drop.y = s.y; drop.vy *= -0.55; drop.vx *= 0.8; drop.sq.kick(160); if (Math.abs(drop.vy) < 40) drop.vy = 0; }
        }
      }
    },
    draw(t) {
      const f = me.fv.v, sc = S.puff.v, sp = S.spread.v, sq = S.sq.v * 0.02;
      const cs = puffs.map((p, i) => [me.x + p.ox * sp * (1 + sq) + p.dx, me.y + p.oy * sp * (1 - sq) + p.dy + sq * 6, p.r * sc * (1 + Math.sin(t * 1.4 + i) * 0.025)]);
      // one outline around all his puffs: the line's colour a little bigger, then his body over it
      const ring = cs.map(([x, y, r]) => `<circle class="fl" cx="${n(x)}" cy="${n(y)}" r="${n(r + 1.25)}"/>`).join("");
      const fill = cs.map(([x, y, r]) => `<circle class="bd" cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`).join("");
      const tint = `<g opacity=".16">` + cs.map(([x, y, r]) => `<circle class="fs" cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`).join("") + `</g>`; // (one even tint: no seams where puffs overlap)
      const grey = S.sad.v > 0.02 ? cs.map(([x, y, r]) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" class="grey" opacity="${n(S.sad.v * 0.3)}"/>`).join("") : "";
      const bow = S.bow.v > 0.02 ? [1, 2, 3, 4].map((a, i) => `<path d="M${n(me.x - 32 + i * 3)} ${n(me.y - 2)} A${32 - i * 3} ${32 - i * 3} 0 0 1 ${n(me.x + 32 - i * 3)} ${n(me.y - 2)}" class="arc-${a}" fill="none" stroke-width="2.4" opacity="${n(S.bow.v * 0.8)}"/>`).join("") : "";
      const body = `<g opacity="${n(S.fade.v)}">${bow}${ring}${fill}${tint}${grey}${faceSVG(me.x + f * 4 * sp, me.y - 1, { s: 1.15, gap: 5 })}</g>`;
      let dr = "";
      if (drop.alive) { const st = clamp(Math.abs(drop.vy) / 600, 0, 0.45), q = drop.sq.v * 0.01, dd = "M0 -9.5 C1.2 -7 3.8 -5.2 3.8 -3.4 A3.8 3.8 0 0 1 -3.8 -3.4 C-3.8 -5.2 -1.2 -7 0 -9.5 Z"; dr = `<g transform="translate(${n(drop.x)} ${n(drop.y)}) scale(${n(1 - st * 0.3 + q)} ${n(1 + st - q)})"><path class="tln bd" d="${dd}"/><path class="tgl" d="${dd}"/></g>`; }
      return { shadow: shadow(me.x, me.y + 15, 20), back: "", rig: body, front: dr };
    },
    hit: (x, y) => puffs.some((p) => Math.hypot(x - (me.x + p.ox + p.dx), y - (me.y + p.oy + p.dy)) < p.r + 4),
    *message(bub) { yield* hideBehind(bub); },
    *typing() {
      face("wide", "smile"); yield* driftTo(90, g.GROUND - 60, 60); Nu.rain = 0.25;
      for (let tt = 0; tt < 3.4; tt += yield) { me.look.x = 70; me.look.y = g.H + 20; }
      Nu.rain = 0; face("open", "smile");
    },
    *petted() { face("happy", "smile"); me.blush.t = 1; S.bow.t = 0.8; S.sq.kick(60); bit("♡", me.x, me.y - 34); yield* wait(1.8); S.bow.t = 0; me.blush.t = 0; face("open", "smile"); },
    grab() { face("wide", "o"); Nu.shake = 0; },
    drag(x, y, vx, vy) {
      hold.x = x; hold.y = y;
      Nu.shake = Math.hypot(vx, vy) > 700 ? Nu.shake + 1 : Math.max(0, Nu.shake - 0.3);
      if (Nu.shake > 10 && !Nu.angry) { Nu.angry = true; face("closed", "flat"); S.sad.t = 1; bit("grr", me.x, me.y - 36); fx("bolt", me.x - 4, me.y + 12, 0, 0, 0.5); fx("bolt", me.x + 8, me.y + 12, 0, 0, 0.5); }
    },
    *droppedOn(bub) { // set down on a message: shy, he hides behind it, then peeks over
      Nu.angry = false; S.sad.t = 0; yield* hideBehind(bub);
    },
    *drop() {
      me.vx = clamp(me.vx, -120, 120); me.vy = clamp(me.vy, -120, 120); Nu.tx = me.x + me.vx * 0.4; Nu.ty = me.y + me.vy * 0.4;
      if (Nu.angry) { Nu.rain = 0.6; yield* wait(1.5); Nu.rain = 0; S.sad.t = 0; Nu.angry = false; }
      face("open", "smile"); yield* wait(1);
    },
    /* ── His ways: shy, and his weather is his mood ── */
    *goTo(x, y) { yield* driftTo(x, y - 6, 90, 8, 6); },
    *stuck(side) { // he fogs up the glass, rains on it in frustration, a little thunder, sniffs; then a shy rainbow
      const edge = side < 0 ? 0 : g.W, y = clamp(me.y, 120, g.GROUND - 120);
      face("wide", "o"); yield* driftTo(edge - side * 30, y, 70, 5);
      me.face = side; me.look.x = edge + side * 50; me.look.y = y;
      for (let i = 0; i < 3; i++) { c.glass("fog", edge - side * 4, y - 10 + i * 10); S.sq.kick(50); yield* wait(0.5); }
      face("closed", "sad"); S.sad.t = 1; Nu.rain = 0.8; bit("snif", me.x, me.y - 34);
      for (let i = 0; i < 3; i++) { c.glass("smear", edge - side * 5, y + 8 + i * 4); yield* wait(0.7); }
      Nu.rain = 0; face("closed", "flat"); bit("grr", me.x, me.y - 34); fx("bolt", me.x - 6, me.y + 14, 0, 0, 0.5); c.glass("knock", edge - side * 3, y); yield* wait(1);
      S.sad.t = 0; face("open", "smile"); S.bow.t = 0.7; bit("bon…", me.x, me.y - 34); yield* wait(1.6); S.bow.t = 0; yield* driftTo(edge - side * 110, y - 30, 45);
    },
    *prank(b) { // he rains on one of their messages: soaked, it turns a little blue
      const p0 = perchOf(b); if (!p0) return;
      face("wide", "smile"); yield* driftTo((p0.left + p0.right) / 2, p0.y - 34, 70, 6);
      face("happy", "laugh"); Nu.rain = 1; bit("plic ploc", me.x, me.y - 30);
      for (let t = 0; t < 2.4; t += yield) { const q = perchOf(b); if (!q) break; Nu.tx = (q.left + q.right) / 2 + Math.sin(t * 2) * ((q.right - q.left) / 2 - 20); Nu.ty = q.y - 34; }
      c.prankOn(b, "wet", 5); Nu.rain = 0; face("happy", "smile"); yield* wait(1); yield* driftTo(me.x + rnd(-70, 70), me.y - 40, 45);
    },
    *caught() { // blushing, he hides behind the nearest message
      Nu.rain = 0; face("wide", "o"); me.blush.t = 1; bit("…", me.x, me.y - 32); yield* wait(0.6);
      const ps = g.PR.filter((p) => p.right - p.left > 90 && p.y > 40 && p.y < g.GROUND - 60).sort((a, b2) => Math.abs((a.y + a.bottom) / 2 - me.y) - Math.abs((b2.y + b2.bottom) / 2 - me.y));
      if (ps[0]) yield* driftTo(clamp(me.x, ps[0].left + 30, ps[0].right - 30), (ps[0].y + ps[0].bottom) / 2 + 6, 90, 6, 4);
      yield* wait(1.5); me.blush.t = 0; face("open", "smile");
    },
    *play(o) { // a shower on the other one, then a rainbow over it: ta-da
      face("happy", "laugh"); yield* driftTo(o.me.x, o.me.y - 64, 80, 6);
      Nu.rain = 1; yield* wait(0.8); o.reach("shower"); yield* wait(1.4); Nu.rain = 0;
      S.bow.t = 1; bit("ta-da", me.x, me.y - 34); yield* wait(2); S.bow.t = 0; face("open", "smile");
    },
    *playedWith(kind, from) {
      me.look.x = from.x; me.look.y = from.y;
      if (kind === "lullaby") { face("closed", "flat"); S.spread.t = 1.25; S.fade.t = 0.6; for (let i = 0; i < 3; i++) { bit("z", me.x + 20, me.y - 26); yield* wait(1); } S.spread.t = 1; S.fade.t = 1; face("open", "smile"); }
      else if (kind === "shower") { face("happy", "laugh"); bit("hihi", me.x, me.y - 32); S.puff.t = 1.2; yield* wait(1.4); S.puff.t = 1; }
      else if (kind === "bounce") { face("wide", "laugh"); yield* driftTo(me.x, me.y - 80, 160, 8, 2); yield* BH.puff(); }
      else if (kind === "letter") { face("wide", "o"); yield* wait(0.5); me.blush.t = 1; S.bow.t = 0.8; face("happy", "smile"); bit("♡", me.x, me.y - 34); yield* wait(1.4); S.bow.t = 0; me.blush.t = 0; }
      else { S.bow.t = 1; face("happy", "smile"); yield* wait(1.4); S.bow.t = 0; }
      face("open", "smile");
    },
    tricks: (() => {
      const pickTheirs = () => { const l = c.theirs().filter((p) => p.y > 60 && p.y < g.GROUND - 60); return l.length ? pick(l) : null; };
      return {
        *glassRain() { face("closed", "sad"); S.sad.t = 0.6; Nu.rain = 0.5; bit("plic", me.x, me.y - 30); for (let i = 0; i < 16; i++) { c.glass("drop", rnd(20, g.W - 20), rnd(40, g.GROUND - 120)); yield* wait(0.2); } Nu.rain = 0; S.sad.t = 0; face("open", "smile"); },
        *lightning() { face("closed", "flat"); S.sad.t = 1; bit("grr", me.x, me.y - 32); yield* wait(0.6); for (let i = 0; i < 2; i++) { c.screen("flash", 0.15); fx("bolt", me.x - 6 + i * 10, me.y + 14, 0, 0, 0.5); yield* wait(0.35); } bit("BRRM", me.x, me.y - 36); yield* wait(1); S.sad.t = 0; face("happy", "laugh"); bit("hihi", me.x, me.y - 32); yield* wait(0.6); face("open", "smile"); },
        *sun() { face("happy", "smile"); S.puff.t = 1.1; c.screen("sun", 5); bit("☀", me.x, me.y - 34); yield* wait(4.5); S.puff.t = 1; face("open", "smile"); },
        *rainbow() { face("happy", "laugh"); S.bow.t = 1; c.glass("rainbow", g.W / 2, clamp(me.y + 40, 160, g.GROUND - 80), g.W * 0.38); bit("ta-da", me.x, me.y - 34); yield* wait(4); S.bow.t = 0; face("open", "smile"); },
        *mist() { // he sits in front of one of their messages: foggy, it blurs, then clears
          const q = pickTheirs(); if (!q) return;
          yield* driftTo((q.left + q.right) / 2, (q.y + q.bottom) / 2, 70, 6); face("closed", "smile"); c.mark(q.el, "cyb-mist", 4); bit("pfff", me.x, me.y - 30); yield* wait(3.8);
          face("open", "smile"); yield* driftTo(me.x + rnd(-60, 60), me.y - 50, 45);
        },
        *hat() { face("happy", "smile"); yield* c.onHeader("photo", "hat", 4, () => { me.blush.t = 1; }); me.blush.t = 0; face("open", "smile"); },
      };
    })(),
    toyHue: 205,
    extent: [46, 20, 16],
  };
};
