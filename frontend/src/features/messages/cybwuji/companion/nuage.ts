import { Spring, clamp, rnd, pick, n, type Make, type Gen } from "./kit";

/*
   Nuage, le timide: puffs on springs around his heart (they lag and jiggle when he moves), the wind
   that carries him. His weather is his mood: rain when blue, a rainbow when happy, thunder if shaken.
    */
export const make: Make = (c) => {
  const { g, me, hold, follow, face, wait, until, bit, fx, faceSVG, shadow, perchOf, landY } = c;
  const say = (_what: string) => {}; // (what it is doing, in words: for the mock-up's panel only)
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
      p = perchOf(bub); if (!p) return; say("… et jette un œil par-dessus");
      yield* driftTo(x + (k ? 18 : -18), p.y - 2, 30, 2.5, 4); me.look.x = me.x + (k ? 80 : -80); me.look.y = me.y; yield* wait(1); me.look.x = me.x - (k ? 80 : -80); yield* wait(0.8);
      p = perchOf(bub); if (!p) return; yield* driftTo(me.x, p.y + 24, 40, 3, 3); yield* wait(0.5);
    }
    p = perchOf(bub); if (!p) return; say("coucou !"); face("happy", "laugh"); yield* driftTo(me.x, p.y - 28, 90, 4, 3); bit("coucou", me.x, me.y - 36); yield* wait(1.2); face("open", "smile");
  }
  const BH: Record<string, () => Gen> = {
    *drift() { say("il dérive au gré du vent"); face("open", "smile"); yield* driftTo(rnd(50, g.W - 50), rnd(50, g.GROUND - 80), rnd(30, 50)); me.look.x = me.x + rnd(-80, 80); me.look.y = me.y + rnd(-40, 60); yield* wait(rnd(1, 2.5)); },
    *hide() { const ps = g.PR.filter((p) => p.right - p.left > 90 && p.y > 40 && p.y < g.GROUND - 60); if (!ps.length) return yield* BH.drift(); say("timide : il se cache derrière une bulle"); yield* hideBehind(pick(ps).el); },
    *rain() {
      say("un coup de blues : il pleut"); face("closed", "sad"); S.sad.t = 1; S.puff.t = 0.94; Nu.rain = 1; yield* wait(4); Nu.rain = 0; S.sad.t = 0; S.puff.t = 1;
      say("… puis le soleil revient : arc-en-ciel"); face("happy", "laugh"); S.bow.t = 1; yield* wait(3); S.bow.t = 0; face("open", "smile");
    },
    *juggle() {
      say("il lance sa goutte et la fait rebondir sur sa tête"); face("wide", "smile"); yield* driftTo(clamp(me.x, 60, g.W - 60), clamp(me.y, 150, g.GROUND - 150), 60);
      Object.assign(drop, { alive: true, x: me.x, y: me.y - 14, vx: 0, vy: -320, n: 0 }); Nu.juggle = true; Nu.max = 140; const ty = me.y;
      for (let tt = 0; tt < 7 && drop.alive && drop.n < 5; tt += yield) { Nu.tx = drop.x; Nu.ty = ty; me.look.x = drop.x; me.look.y = drop.y; }
      Nu.juggle = false; face("happy", "laugh"); say("… et la laisse filer : plic"); Nu.tx = me.x + me.face * 40;
      for (let tt = 0; tt < 2.5 && drop.alive; tt += yield) { me.look.x = drop.x; me.look.y = drop.y; }
      yield* wait(0.6); face("open", "smile"); Nu.max = 45;
    },
    *puff() { say("il se gonfle… et pfff"); face("wide", "o"); S.puff.t = 1.3; yield* wait(1.3); S.puff.t = 1; face("happy", "smile"); for (let i = 0; i < 5; i++) fx("dot", me.x + me.face * 22, me.y + rnd(-6, 6), me.face * rnd(60, 110), rnd(-10, 10), 0.6, 1.2); bit("pfff", me.x + me.face * 30, me.y - 18); yield* wait(0.8); face("open", "smile"); },
    *sleep() {
      say("il s'endort et devient brume"); face("closed", "flat"); yield* driftTo(clamp(me.x, 40, g.W - 40), g.GROUND - 22, 30); S.spread.t = 1.3; S.fade.t = 0.55;
      for (let tt = 0; tt < 20; tt += yield) if (Math.random() < 0.012) bit("z", me.x + 20, me.y - 26);
      S.spread.t = 1; S.fade.t = 1; face("open", "smile"); yield* driftTo(me.x, me.y - 50, 40);
    },
  };
  return {
    life: [["drift", 4], ["hide", 2.2], ["rain", 1.4], ["juggle", 2], ["puff", 1.2]], B: BH,
    calm() { Nu.rain = 0; Nu.juggle = false; Nu.max = 45; S.bow.t = 0; S.sad.t = 0; S.puff.t = 1; S.spread.t = 1; S.fade.t = 1; me.blush.t = 0; },
    step(dt, t) {
      for (const s of Object.values(S)) s.step(dt); drop.sq.step(dt);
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
    *message(bub) { say("un message : timide, il se cache derrière"); yield* hideBehind(bub); },
    *typing() {
      say("elle écrit : il bruine d'impatience"); face("wide", "smile"); yield* driftTo(90, g.GROUND - 60, 60); Nu.rain = 0.25;
      for (let tt = 0; tt < 3.4; tt += yield) { me.look.x = 70; me.look.y = g.H + 20; }
      Nu.rain = 0; face("open", "smile");
    },
    *petted() { say("caressé : il rosit, un petit arc-en-ciel"); face("happy", "smile"); me.blush.t = 1; S.bow.t = 0.8; S.sq.kick(60); bit("♡", me.x, me.y - 34); yield* wait(1.8); S.bow.t = 0; me.blush.t = 0; face("open", "smile"); },
    grab() { face("wide", "o"); Nu.shake = 0; say("on le tire : il s'étire comme du coton"); },
    drag(x, y, vx, vy) {
      hold.x = x; hold.y = y;
      Nu.shake = Math.hypot(vx, vy) > 700 ? Nu.shake + 1 : Math.max(0, Nu.shake - 0.3);
      if (Nu.shake > 10 && !Nu.angry) { Nu.angry = true; face("closed", "flat"); S.sad.t = 1; bit("grr", me.x, me.y - 36); fx("bolt", me.x - 4, me.y + 12, 0, 0, 0.5); fx("bolt", me.x + 8, me.y + 12, 0, 0, 0.5); }
    },
    *drop() {
      me.vx = clamp(me.vx, -120, 120); me.vy = clamp(me.vy, -120, 120); Nu.tx = me.x + me.vx * 0.4; Nu.ty = me.y + me.vy * 0.4;
      if (Nu.angry) { say("il gronde un peu, pleut… puis se calme"); Nu.rain = 0.6; yield* wait(1.5); Nu.rain = 0; S.sad.t = 0; Nu.angry = false; }
      else say("lâché : il reprend sa place, tout doux");
      face("open", "smile"); yield* wait(1);
    },
    toyHue: 205,
  };
};
