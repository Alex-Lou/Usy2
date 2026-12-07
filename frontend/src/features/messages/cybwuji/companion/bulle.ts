import { Spring, clamp, lerp, rnd, pick, n, DEG, ik, G, type Make, type Gen, type Perch } from "./kit";
import { freeOn, nextPerch } from "./nav";

/*
   Bulle, la bavarde: a speech bubble on two little legs. She hops everywhere (both feet together),
   talks to herself, carries her letter over her head, opens it, reads it, throws it in the air.
    */
export const make: Make = (c) => {
  const { g, me, hold, follow, face, wait, until, bit, faceSVG, shadow, perchOf, poke } = c;
  const S = { swing: new Spring(0, 70, 7), sq: new Spring(0, 220, 13), crouch: new Spring(0, 140, 15), aL: new Spring(0.35, 80, 8), aR: new Spring(0.35, 80, 8), wag: new Spring(0, 90, 5), tilt: new Spring(0, 70, 9) };
  const B: { ground: boolean; perchEl: Element | null; want: Element | "any" | null; talk: { txt: string; t: number; life: number } | null; wag: number; hands: "up" | "front" | "down" | null; hL: number[]; hR: number[]; feet: number[][] } = { ground: true, perchEl: null, want: null, talk: null, wag: 0, hands: null, hL: [0, 0], hR: [0, 0], feet: [[0, 0], [0, 0]] };
  const L = { x: 290, y: g.GROUND - 4, vx: 0, vy: 0, rot: 0, flap: new Spring(0, 120, 12), held: false, ground: true, seed: rnd(0, 6) };
  me.x = 150; me.y = g.GROUND; me.look = { x: 290, y: g.GROUND - 20 };
  B.feet = [[me.x - 5, g.GROUND], [me.x + 5, g.GROUND]]; B.hL = [me.x - 19, g.GROUND - 26]; B.hR = [me.x + 19, g.GROUND - 26];
  const surf = () => perchOf(B.perchEl)?.y ?? g.GROUND;
  const talk = (txt: string, life = 1.1) => (B.talk = { txt, t: 0, life });
  function body() {
    const f = me.fv.v, sx = 1 + S.sq.v * 0.045, sy = 1 - S.sq.v * 0.045;
    const hipY = me.y - 9 * (1 - S.crouch.v * 0.65) - 1, w = 34 * sx, h = 26 * sy, bx = me.x, by = hipY - h / 2;
    return { f, w, h, bx, by, hipY, top: by - h / 2 };
  }
  function jump(x: number, y: number, el: Element | "any" | null, apex = 16) { // a real arc: up first, down onto it
    const dy = y - me.y, up = Math.max(apex, -dy + apex * 0.6);
    const vy = -Math.sqrt(2 * G * up), tUp = -vy / G, tDown = Math.sqrt(Math.max(0.001, (2 * (up + dy)) / G));
    me.vy = vy; me.vx = (x - me.x) / (tUp + tDown); B.ground = false; B.perchEl = null; B.want = el;
    if (Math.abs(me.vx) > 5) me.face = Math.sign(me.vx);
    S.sq.kick(-45);
  }
  function land(p: Perch | null) { if (me.vy > 260) poke(me.x, me.y); B.ground = true; B.perchEl = p ? p.el : null; me.y = p ? p.y : g.GROUND; S.sq.kick(Math.min(150, me.vy * 0.32)); me.vy = 0; me.vx = 0; B.want = null; }
  function* hopTo(x: number, fast = false): Gen { // hop, hop, hop: crouch, spring, land soft
    B.wag = 1;
    for (let k = 0; k < 24; k++) {
      const p = perchOf(B.perchEl);
      const to = p ? clamp(x, p.x0 + 4, p.x1 - 4) : clamp(x, 22, g.W - 22), dx = to - me.x;
      if (Math.abs(dx) < 3) break;
      me.face = Math.sign(dx);
      S.crouch.t = 1; S.sq.t = 3; yield* wait(fast ? 0.07 : 0.12);
      S.crouch.t = 0; S.sq.t = 0;
      jump(me.x + clamp(dx, fast ? -42 : -30, fast ? 42 : 30), surf(), B.perchEl, fast ? 13 : rnd(10, 18));
      yield* until(() => B.ground, 2);
      yield* wait(fast ? 0.02 : rnd(0.04, 0.12));
    }
    B.wag = 0;
  }
  function* hopDown(): Gen {
    const p = perchOf(B.perchEl); if (!p) return;
    const dir = me.x < (p.x0 + p.x1) / 2 ? -1 : 1, edge = dir < 0 ? p.x0 : p.x1;
    yield* hopTo(edge - dir * 3); me.face = dir; me.look.x = me.x + dir * 30; me.look.y = g.GROUND;
    S.crouch.t = 0.8; yield* wait(0.2); S.crouch.t = 0;
    jump(clamp(edge + dir * 34, 24, g.W - 24), g.GROUND, null, 12); yield* until(() => B.ground, 3);
  }
  const BH: Record<string, () => Gen> = {
    *parkour() { // from bubble to bubble, hop after hop, zigzagging
      if (!B.perchEl) yield* BH.climb();
      const seen = new Set<Element>();
      for (let k = 0; k < 3 && B.perchEl; k++) {
        const p = perchOf(B.perchEl); if (!p) break;
        seen.add(p.el);
        const q = nextPerch(g, p, me.x, me.y, seen); if (!q) break;
        const tx = clamp(freeOn(g, q.x0 + 6, q.x1 - 6, q.y, 44), 24, g.W - 24);
        yield* hopTo(clamp(tx, p.x0 + 4, p.x1 - 4), true);
        me.face = Math.sign(tx - me.x) || me.face; me.look.x = tx; me.look.y = q.y; face("wide", "o"); talk(pick(["hop !", "!", "hiii"]), 0.8);
        S.crouch.t = 1; S.sq.t = 3; yield* wait(0.16); S.crouch.t = 0; S.sq.t = 0;
        const r = perchOf(q.el); if (!r) break;
        jump(tx, r.y, r.el, r.y < me.y ? 18 : 10); yield* until(() => B.ground, 3);
        face("happy", "laugh"); yield* wait(0.2);
      }
      face("open", "smile");
    },
    *hop() { face("open", "smile"); const p = perchOf(B.perchEl); yield* hopTo(p ? freeOn(g, p.x0, p.x1, p.y, 44) : freeOn(g, 40, g.W - 40, g.GROUND, 44)); me.look.x = me.x + rnd(-90, 90); me.look.y = me.y - rnd(10, 90); yield* wait(rnd(0.4, 1)); },
    *chatter() {
      face("happy", "laugh");
      for (const w of [pick(["bla", "bla bla"]), pick(["!", "?!"]), pick(["hihi", "oh !"]), pick(["♪", "bla"])]) {
        talk(w, 0.9); S.aR.t = 2.6; S.sq.kick(40); B.wag = 1; me.eyes = pick(["happy", "open", "wide"]); yield* wait(0.35); S.aR.t = 0.35; yield* wait(0.5);
      }
      B.wag = 0; face("open", "smile");
    },
    *letter() {
      if (B.perchEl) yield* hopDown();
      if (!L.ground) yield* until(() => L.ground, 4);
      face("wide", "o"); me.look.x = L.x; me.look.y = L.y;
      yield* hopTo(L.x + (L.x > me.x ? -12 : 12));
      me.face = Math.sign(L.x - me.x) || 1;
      S.crouch.t = 1; B.hands = "down"; yield* wait(0.35);
      L.held = true; B.hands = "up"; S.crouch.t = 0; face("happy", "smile"); talk("!"); yield* wait(0.4);
      yield* hopTo(rnd(50, g.W - 50));
      B.hands = "front"; L.flap.t = 1; face("open", "o"); yield* wait(0.6);
      me.eyes = "open"; me.mouth = "smile";
      for (let i = 0; i < 4; i++) { me.look.x = L.x + (i % 2 ? 30 : -30); me.look.y = L.y + 10; yield* wait(0.35); }
      talk("♡"); face("happy", "smile"); B.wag = 1; me.blush.t = 1; yield* wait(0.9);
      L.flap.t = 0; B.hands = "up"; yield* wait(0.25);
      L.held = false; L.ground = false; L.vx = me.face * rnd(20, 50); L.vy = -340; B.hands = null; S.aL.t = S.aR.t = 2.8; S.sq.kick(50); yield* wait(0.3);
      S.aL.t = S.aR.t = 0.35; B.wag = 0; me.blush.t = 0;
      for (let t = 0; !L.ground && t < 4; t += yield) { me.look.x = L.x; me.look.y = L.y; }
      face("open", "smile");
    },
    *climb() {
      const ps = g.PR.filter((p) => p.x1 - p.x0 > 50 && p.y > 40 && p.y > g.GROUND - 330 && p.y < g.GROUND - 40);
      if (B.perchEl || !ps.length) return yield* BH.hop();
      const p0 = pick(ps), under = clamp(lerp(p0.x0, p0.x1, Math.random() < 0.5 ? 0.2 : 0.8), 30, g.W - 30);
      face("wide", "smile"); yield* hopTo(under + (me.x < under ? -32 : 32));
      me.face = Math.sign(under - me.x) || 1; me.look.x = under; me.look.y = p0.y - 10;
      S.crouch.t = 1; S.sq.t = 3; for (let i = 0; i < 4; i++) { S.tilt.t = i % 2 ? 4 : -4; yield* wait(0.1); } S.tilt.t = 0; S.crouch.t = 0; S.sq.t = 0;
      const p = perchOf(p0.el); if (!p) return;
      jump(under, p.y, p.el, 22); yield* until(() => B.ground, 3);
      if (!B.perchEl) return;
      face("happy", "smile"); talk("!"); yield* hopTo(rnd(p.x0 + 8, p.x1 - 8));
      const q = perchOf(B.perchEl); if (!q) return;
      const dir = Math.random() < 0.5 ? -1 : 1; yield* hopTo(dir < 0 ? q.x0 : q.x1); me.face = dir;
      S.tilt.t = dir * 28; me.look.x = me.x + dir * 30; me.look.y = me.y + 60; face("open", "o"); yield* wait(1.4);
      talk("?!"); face("happy", "laugh"); yield* wait(1.2); S.tilt.t = 0; face("open", "smile"); yield* wait(0.4);
      yield* hopDown();
    },
    *sit(long = rnd(2.5, 4.5)) {
      S.crouch.t = 1; face("open", "smile");
      for (let t = 0; t < long; t += yield) { if (Math.random() < 0.02) { me.look.x = rnd(0, g.W); me.look.y = rnd(0, g.H); } if (Math.random() < 0.01) talk(pick(["?", "♪", "hm"])); }
      S.crouch.t = 0;
    },
    *sleep() {
      face("closed", "flat"); S.crouch.t = 1; B.talk = null;
      for (let t = 0; t < 22; t += yield) { S.sq.t = 3.5 + Math.sin(t * 1.7); if (Math.random() < 0.012) bit("z", me.x + me.face * 14, me.y - 44); }
      S.sq.t = 0; S.crouch.t = 0; face("open", "smile"); talk("!"); yield* wait(0.5);
    },
  };
  const springs = Object.values(S); // (once: not a new list each image)
  return {
    life: [["hop", 3], ["chatter", 2], ["letter", 2.4], ["climb", 1.6], ["parkour", 2.2], ["sit", 2]], B: BH,
    calm() { B.hands = null; B.wag = 0; S.crouch.t = 0; S.tilt.t = 0; S.sq.t = 0; me.blush.t = 0; L.flap.t = 0; if (L.held) { L.held = false; L.ground = false; L.vy = -60; } },
    step(dt, t) {
      if (me.held) { follow(dt, 160, 20); S.swing.t = clamp(me.vx * 0.06, -24, 24); }
      else {
        S.swing.t = 0;
        if (B.ground) {
          const p = perchOf(B.perchEl); if (B.perchEl && !p) B.perchEl = null;
          me.y = p ? p.y : g.GROUND;
          if (p && (me.x < p.x0 - 6 || me.x > p.x1 + 6)) { B.ground = false; B.perchEl = null; me.vy = 0; B.want = null; }
        } else {
          const py = me.y; me.vy += G * dt; me.x += me.vx * dt; me.y += me.vy * dt;
          if (me.vy > 0) {
            for (const p of g.PR) if (me.x > p.x0 - 6 && me.x < p.x1 + 6 && me.y >= p.y && py <= p.y + 7 && (B.want === p.el || B.want === "any")) { land(p); break; }
            if (!B.ground && me.y >= g.GROUND) land(null);
          }
        }
        me.x = clamp(me.x, 20, g.W - 20);
      }
      if (!B.hands) { if (me.held) { S.aL.t = 2.5 + Math.sin(t * 5) * 0.15; S.aR.t = 2.5 + Math.sin(t * 5 + 1.5) * 0.15; } else if (!B.ground) S.aL.t = S.aR.t = me.vy < 0 ? 2.4 : 1.5; else if (S.aL.t > 2) S.aL.t = S.aR.t = 0.35; }
      S.wag.t = B.wag ? Math.sin(t * 17) : 0;
      for (const s of springs) s.step(dt);
      L.flap.step(dt);
      if (B.talk && (B.talk.t += dt) > B.talk.life) B.talk = null;
      const b = body();
      // her letter: carried, or a sheet of paper that flutters down
      if (L.held) { if (B.hands === "front") { L.x = b.bx + b.f * 15; L.y = b.by + 3; } else { L.x = b.bx; L.y = b.top - 6; } L.rot = lerp(L.rot, 0, 0.3); }
      else if (!L.ground) {
        L.vy += (L.vy < 0 ? 900 : 380) * dt; if (L.vy > 75) L.vy = lerp(L.vy, 75, 0.2);
        L.vx = lerp(L.vx, Math.sin(t * 3.6 + L.seed) * 50, 0.06); L.x = clamp(L.x + L.vx * dt, 12, g.W - 12); L.y += L.vy * dt;
        L.rot = lerp(L.rot, Math.sin(t * 3.6 + L.seed) * 0.6, 0.15);
        if (L.y >= g.GROUND - 4) { L.y = g.GROUND - 4; L.ground = true; L.vx = L.vy = 0; }
      } else { L.rot = lerp(L.rot, 0, 0.2); L.y = g.GROUND - 4; }
      // her feet: planted together, tucked in the air, kicking when held
      for (const i of [0, 1]) {
        const side = i ? 1 : -1; let tx, ty;
        if (me.held) { tx = b.bx + side * 5.5 + Math.sin(t * 6 + i * Math.PI) * 1.5; ty = b.hipY + 9.5 - Math.max(0, Math.sin(t * 6 + i * Math.PI)) * 2.5; } // legs dangling, a little kick each
        else if (!B.ground) { tx = b.bx + side * 4.5 - me.vx * 0.015; ty = b.hipY + 6; }
        else { tx = me.x + side * 5.5 + b.f * 1.2; ty = surf(); }
        B.feet[i][0] = lerp(B.feet[i][0], tx, 0.6); B.feet[i][1] = lerp(B.feet[i][1], ty, 0.6);
      }
      // her hands: on the letter, or where her arms swing
      for (const i of [0, 1]) {
        const side = i ? 1 : -1, a = i ? S.aR.v : S.aL.v, sx = side < 0 ? b.bx - b.w / 2 + 1.5 : b.bx + b.w / 2 - 1.5, sy = b.by + 2; let tx, ty;
        if (B.hands === "up" || B.hands === "front") { tx = L.x + side * 7; ty = L.y + 1; }
        else if (B.hands === "down") { tx = L.x + side * 6; ty = L.y; }
        else { tx = sx + side * Math.sin(a) * 10; ty = sy + Math.cos(a) * 10; }
        const hd = i ? B.hR : B.hL; hd[0] = lerp(hd[0], tx, 0.5); hd[1] = lerp(hd[1], ty, 0.5);
      }
    },
    draw(t) {
      const b = body(), f = b.f, x0 = b.bx - b.w / 2, x1 = b.bx + b.w / 2, y0 = b.top, y1 = b.by + b.h / 2, rr = Math.min(9, b.h / 2);
      const tx = b.bx - f * b.w * 0.12, tip = [tx - f * 4.5 + S.wag.v * 3.5, y1 + 6.5];
      const d = `M${n(x0 + rr)} ${n(y0)} H${n(x1 - rr)} Q${n(x1)} ${n(y0)} ${n(x1)} ${n(y0 + rr)} V${n(y1 - rr)} Q${n(x1)} ${n(y1)} ${n(x1 - rr)} ${n(y1)} H${n(tx + 3.6)} L${n(tip[0])} ${n(tip[1])} L${n(tx - 3.6)} ${n(y1)} H${n(x0 + rr)} Q${n(x0)} ${n(y1)} ${n(x0)} ${n(y1 - rr)} V${n(y0 + rr)} Q${n(x0)} ${n(y0)} ${n(x0 + rr)} ${n(y0)} Z`;
      const leg = (i: number) => {
        const side = i ? 1 : -1, hx = b.bx + side * 5 + f, hy = b.hipY - 3, [fx2, fy2] = B.feet[i];
        const [kx, ky, ex, ey] = ik(hx, hy, fx2, fy2 - 1.2, 5.2, 5.6, -Math.sign(f || 1));
        const p = `M${n(hx)} ${n(hy)} L${n(kx)} ${n(ky)} L${n(ex)} ${n(ey)}`;
        return `<path class="leg" stroke-width="5.4" d="${p}"/><path class="legin" stroke-width="2.2" d="${p}"/><ellipse class="ln gl" cx="${n(ex + f * 1.3)}" cy="${n(ey + 0.2)}" rx="3.3" ry="2"/>`;
      };
      const arm = (i: number) => {
        const side = i ? 1 : -1, sx = side < 0 ? x0 + 1.5 : x1 - 1.5, sy = b.by + 2, [hx, hy] = i ? B.hR : B.hL, cx = (sx + hx) / 2 + side * 2.5, cy = (sy + hy) / 2 + 2;
        const p = `M${n(sx)} ${n(sy)} Q${n(cx)} ${n(cy)} ${n(hx)} ${n(hy)}`;
        return `<path class="leg" stroke-width="4" d="${p}"/><path class="legin" stroke-width="1.5" d="${p}"/><circle class="ln gl" stroke-width="1.6" cx="${n(hx)}" cy="${n(hy)}" r="1.9"/>`;
      };
      let tb = "";
      if (B.talk) { // what she says, in a little bubble of her own
        const k = clamp(B.talk.t / 0.15, 0, 1), fade = clamp((B.talk.life - B.talk.t) / 0.2, 0, 1), txt = B.talk.txt;
        const bw = txt === "…" ? 24 : 10 + txt.length * 5.6, cx = b.bx + f * 13, cy = y0 - 12;
        const inner = txt === "…" ? [0, 1, 2].map((j) => `<circle class="fl" cx="${-6 + j * 6}" cy="${n(-Math.max(0, Math.sin(t * 9 - j * 0.9)) * 2)}" r="1.6"/>`).join("") : `<text text-anchor="middle" y="3.2">${txt}</text>`;
        tb = `<g transform="translate(${n(cx)} ${n(cy)}) scale(${n(k)})" opacity="${n(fade)}"><rect class="ln bd" stroke-width="1.6" x="${n(-bw / 2)}" y="-7.5" width="${n(bw)}" height="15" rx="7.5"/><path class="ln" stroke-width="1.6" d="M${n(-f * 3)} 7.5 l${n(-f * 3)} 4.5"/>${inner}</g>`;
      }
      const v = L.flap.v;
      const letter = `<g transform="translate(${n(L.x)} ${n(L.y)}) rotate(${n(L.rot / DEG)})">` +
        (v > 0.05 ? `<rect class="tln tgl" x="-5.5" y="${n(-3 - 6 * v)}" width="11" height="8" rx="1"/><path class="tln" stroke-width="1" d="M-3.5 ${n(-1 - 6 * v)} h7 M-3.5 ${n(1.2 - 6 * v)} h5"/>` : "") +
        `<rect class="tln bd" x="-7.5" y="-4.5" width="15" height="10" rx="1.6"/><rect class="tgl" x="-7.5" y="-4.5" width="15" height="10" rx="1.6"/>` +
        `<path class="tln" d="M-7.5 -4.5 L0 ${n(lerp(1.2, -11, v))} L7.5 -4.5"/>` +
        (v < 0.3 ? `<path class="tfl" d="M0 1.8 l-1.8 -1.7 a1.05 1.05 0 0 1 1.8 -1.2 a1.05 1.05 0 0 1 1.8 1.2 z"/>` : "") + `</g>`;
      const upper = `<g transform="rotate(${n(S.tilt.v)} ${n(b.bx)} ${n(b.hipY)})"><path class="ln bd" d="${d}"/><path class="gl" d="${d}"/>${faceSVG(b.bx + f * 3, b.by - 1, { s: 1.15, gap: 5 })}${arm(0)}${arm(1)}</g>`;
      return { shadow: shadow(me.x, me.y, 15), back: L.held ? "" : letter, rig: `<g transform="rotate(${n(S.swing.v)} ${n(b.bx)} ${n(b.top)})">${leg(0)}${leg(1)}${upper}${tb}</g>`, front: L.held ? letter : "" };
    },
    hit: (x, y) => { const b = body(); return Math.abs(x - b.bx) < b.w / 2 + 8 && Math.abs(y - b.by) < b.h / 2 + 10; },
    *message(bub) {
      face("wide", "o"); talk("!");
      const p0 = perchOf(bub); if (!p0) return;
      me.look.x = (p0.x0 + p0.x1) / 2; me.look.y = p0.y; yield* wait(0.4);
      if (B.perchEl && B.perchEl !== bub) yield* hopDown();
      if (B.perchEl !== bub) {
        const p = perchOf(bub); if (!p || p.y < g.GROUND - 330) return;
        const under = clamp((p.x0 + p.x1) / 2 + rnd(-20, 20), 30, g.W - 30);
        yield* hopTo(under + (me.x < under ? -30 : 30), true); me.face = Math.sign(under - me.x) || 1;
        S.crouch.t = 1; yield* wait(0.18); S.crouch.t = 0; const q = perchOf(bub); if (!q) return; jump(under, q.y, q.el, 20); yield* until(() => B.ground, 3);
      }
      face("happy", "laugh"); B.wag = 1;
      for (let i = 0; i < 3; i++) { const q = perchOf(bub); if (!q || B.perchEl !== bub) break; jump(me.x, q.y, q.el, 9); yield* until(() => B.ground, 2); }
      talk("coucou !", 1.4); yield* wait(1.6); B.wag = 0; face("open", "smile");
    },
    *typing() {
      if (B.perchEl) yield* hopDown();
      yield* hopTo(70, true); me.face = 1; me.look.x = 60; me.look.y = g.H + 20; face("wide", "smile"); talk("…", 3.4);
      for (let i = 0; i < 6; i++) { S.tilt.t = i % 2 ? 8 : -8; yield* wait(0.5); } S.tilt.t = 0; face("open", "smile");
    },
    *petted() {
      talk("hihi", 1.2); face("happy", "laugh"); me.blush.t = 1; B.wag = 1;
      for (let i = 0; i < 4; i++) { S.tilt.t = i % 2 ? 8 : -8; S.sq.kick(30); yield* wait(0.18); }
      S.tilt.t = 0; B.wag = 0; yield* wait(0.5); me.blush.t = 0; face("open", "smile");
    },
    grab() { B.ground = false; B.perchEl = null; face("wide", "o"); talk("hé !", 1.5); },
    drag(x, y) { hold.x = x; hold.y = y + 36; },
    *droppedOn(bub) { // set down on a message: she hops up onto it, and says hello
      const p = perchOf(bub); if (!p) return;
      me.vx = me.vy = 0; jump(clamp(me.x, p.x0 + 6, p.x1 - 6), p.y, bub, 12); yield* until(() => B.ground, 3);
      face("happy", "laugh"); talk("coucou !", 1.3); B.wag = 1; yield* wait(1.4); B.wag = 0; face("open", "smile");
    },
    *drop() {
      me.vx = clamp(me.vx, -260, 260); me.vy = clamp(me.vy, -400, 250); B.want = "any";
      yield* until(() => B.ground, 4); talk("ouf"); face("happy", "smile"); yield* wait(0.8); face("open", "smile");
    },
    /* ── Her ways: a chatterbox, all feet and words ── */
    *goTo(x) { if (B.perchEl) yield* hopDown(); yield* hopTo(x, true); },
    *stuck(side) { // her palms on the glass, « hé ho ! », toc toc toc, she stamps her feet, then sits and sulks
      const edge = side < 0 ? 0 : g.W;
      if (B.perchEl) yield* hopDown();
      yield* hopTo(edge - side * 26, true); me.face = side; me.look.x = edge + side * 40; me.look.y = me.y - 30;
      face("wide", "o"); talk("hé ho !", 1.2); S.aL.t = S.aR.t = 2.5; yield* wait(0.3);
      c.glass("palm", edge - side * 3, me.y - 34); yield* wait(0.15); c.glass("palm", edge - side * 3, me.y - 20); yield* wait(0.9);
      for (let i = 0; i < 3; i++) { S.aR.t = i % 2 ? 2.8 : 1.9; S.tilt.t = side * 6; c.glass("knock", edge - side * 3, me.y - 28); talk("toc", 0.4); yield* wait(0.28); S.tilt.t = 0; yield* wait(0.08); }
      S.aL.t = S.aR.t = 0.35; face("closed", "flat"); talk("ouvrez !", 1.2);
      for (let i = 0; i < 3; i++) { jump(me.x, surf(), B.perchEl, 9); yield* until(() => B.ground, 2); }
      me.face = -side; S.crouch.t = 1; face("closed", "flat"); talk("pff…", 1.8); yield* wait(2.2);
      S.crouch.t = 0; face("open", "smile"); talk("bon…", 1); yield* wait(0.8);
    },
    *prank(b) { // she climbs on one of their messages and reads it aloud, then stamps it « lu ✓ » (in her colour)
      if (B.perchEl !== b) {
        if (B.perchEl) yield* hopDown();
        const p = perchOf(b); if (!p || p.y < g.GROUND - 330) return;
        const under = clamp((p.x0 + p.x1) / 2, 30, g.W - 30);
        yield* hopTo(under + (me.x < under ? -30 : 30), true); me.face = Math.sign(under - me.x) || 1;
        S.crouch.t = 1; yield* wait(0.18); S.crouch.t = 0; const q = perchOf(b); if (!q) return; jump(under, q.y, q.el, 20); yield* until(() => B.ground, 3);
        if (B.perchEl !== b) return;
      }
      me.look.x = me.x + me.face * 20; me.look.y = me.y + 30; face("open", "o"); B.hands = null;
      for (const w of ["hmm…", "bla bla", "bla ?!"]) { talk(w, 1); B.wag = 1; S.tilt.t = me.face * 6; yield* wait(1.05); S.tilt.t = 0; }
      B.wag = 0; c.prankOn(b, "read", 5); S.sq.kick(60); talk("lu ✓", 1.2); face("happy", "laugh"); yield* wait(1.3);
      yield* hopDown(); face("open", "smile");
    },
    *caught() { // « oups ! », then she whistles as if nothing happened
      B.wag = 0; face("wide", "o"); me.blush.t = 1; talk("oups !", 1); S.tilt.t = -6; yield* wait(0.8); S.tilt.t = 0;
      me.look.x = me.x - me.face * 80; me.look.y = me.y - 80; face("open", "smile"); talk("♪", 1.6);
      yield* hopTo(clamp(me.x + rnd(-120, 120), 30, g.W - 30)); me.blush.t = 0; talk("♪ fiou", 1);
    },
    *play(o) { // a letter for the other one: « pour toi ! »
      me.face = Math.sign(o.me.x - me.x) || 1; me.look.x = o.me.x; me.look.y = o.me.y;
      face("happy", "laugh"); talk("pour toi !", 1.4); S.aR.t = 1.9; B.wag = 1; yield* wait(0.6);
      bit("✉", (me.x + o.me.x) / 2, Math.min(me.y, o.me.y) - 40); o.reach("letter"); yield* wait(0.9);
      S.aR.t = 0.35; me.blush.t = 1; talk("♡", 1); yield* wait(1.2); me.blush.t = 0; B.wag = 0; face("open", "smile");
    },
    *playedWith(kind, from) {
      me.look.x = from.x; me.look.y = from.y; me.face = Math.sign(from.x - me.x) || me.face;
      if (kind === "lullaby") { S.crouch.t = 1; face("closed", "smile"); talk("…", 2); for (let i = 0; i < 3; i++) { bit("z", me.x + me.face * 14, me.y - 44); yield* wait(0.9); } S.crouch.t = 0; face("wide", "o"); talk("hein ?", 1); yield* wait(0.8); }
      else if (kind === "shower") { face("closed", "o"); talk("hé !", 0.8); yield* wait(0.6); for (let i = 0; i < 6; i++) { S.tilt.t = i % 2 ? 10 : -10; c.fx("dot", me.x + rnd(-14, 14), me.y - 20, rnd(-110, 110), -rnd(20, 90), 0.5, 1); yield* wait(0.09); } S.tilt.t = 0; talk("brrr", 1); yield* wait(0.8); }
      else if (kind === "bounce") { if (B.perchEl) yield* hopDown(); face("happy", "laugh"); talk("wiii !", 1); jump(me.x, g.GROUND, null, 70); yield* until(() => B.ground, 3); }
      else if (kind === "letter") { face("wide", "o"); S.aL.t = S.aR.t = 1.8; yield* wait(0.5); face("happy", "smile"); me.blush.t = 1; talk("♡", 1.2); B.wag = 1; yield* wait(1.3); B.wag = 0; me.blush.t = 0; S.aL.t = S.aR.t = 0.35; }
      else { face("wide", "laugh"); talk("ooh !", 1); for (let i = 0; i < 2; i++) { jump(me.x, surf(), B.perchEl, 12); yield* until(() => B.ground, 2); } }
      face("open", "smile");
    },
    tricks: (() => {
      const pickTheirs = () => { const l = c.theirs().filter((p) => p.y > 60 && p.y < g.GROUND - 60); return l.length ? pick(l) : null; };
      return {
        *correct() { // « faute ! »: she strikes a word and writes it again in her hand
          const q = pickTheirs(); if (!q) return;
          if (B.perchEl) yield* hopDown();
          yield* hopTo(clamp((q.left + q.right) / 2, 30, g.W - 30), true); me.look.x = (q.left + q.right) / 2; me.look.y = q.y;
          face("wide", "o"); talk("hm ?", 0.9); yield* wait(0.9);
          if (!c.rewrite(q.el, "patrick", 6)) return;
          S.aR.t = 2.6; talk("corrigé !", 1.3); face("happy", "laugh"); yield* wait(1.4); S.aR.t = 0.35; face("open", "smile");
        },
        *name() { // up on the header: the name is hers now
          face("happy", "laugh"); talk("hihi", 0.8);
          yield* c.onHeader("name", "sit", 4, () => { const el = c.headerEl("name"); if (el) c.rewrite(el, "patrick", 4, { text: () => "Bulle" }); });
          face("open", "smile");
        },
        *heart() { // a little heart drawn beside one of their messages
          const q = pickTheirs(); if (!q) return;
          if (B.perchEl) yield* hopDown();
          const x = q.right + 14 < g.W - 10 ? q.right + 14 : q.left - 14;
          yield* hopTo(clamp(x, 30, g.W - 30), true); S.aR.t = 2.4; c.glass("heart", x, (q.y + q.bottom) / 2); talk("♡", 1); me.blush.t = 1; yield* wait(1.4); S.aR.t = 0.35; me.blush.t = 0;
        },
        *photo() { face("happy", "laugh"); yield* c.onHeader("photo", "sit", 3.5, () => { talk("c'est moi !", 1.4); }); face("open", "smile"); },
      };
    })(),
    toyHue: 32,
    extent: [40, 46, 2],
  };
};
