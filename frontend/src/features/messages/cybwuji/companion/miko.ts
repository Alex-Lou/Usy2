import { Spring, clamp, lerp, rnd, pick, n, ik, G, type Make, type Me, type Perch, type Gen, type PlayKind } from "./kit";
import { behind, freeOn, nextPerch } from "./nav";

/*
 * Miko, en vrai chat (the validated mock-up, docs/maquettes/compagnon-vivant/index.html): a body that
 * walks on its four legs (two bones each, set on the floor, a walk then a gallop), a tail of nine
 * springs that says his mood, ears on springs, a head that looks and blinks (WuOS's Miko's eyes).
 * He sits, grooms, stretches, kneads, climbs the bubbles and sits on their edge, stalks his ball of
 * yarn and chases it, has his mad moments, sleeps curled up. Carried by the scruff, he hangs.
 *
 * Back as a companion (« Miko revient »): the ears of the neon cat of the start-up screen, a little
 * smaller, and a cat's mischief, all of it on the screen's own things and never over a message's
 * words (beside a bubble, on its top, behind it, or on the glass): his claws on the glass or a
 * bubble's top, a letter of a message eaten, a tiny dropping hidden at once, a hairball, hanging on
 * a bubble's corner, a letter pushed off a bubble while he looks at you, the header's photo.
 */
/** His size on the screen (his body is drawn round his feet, then scaled). */
const S = 0.8;
type Pt = [number, number];
/** His body's key points (from his pose), with the visible facing f. */
interface Pts { R: Pt; F: Pt; head: Pt; f: number; rearH: number; frontH: number }
interface Leg { front: number; near: number; fx: number; fy: number; sx: number; sy: number; tx: number; ty: number; t: number; step: boolean; override: ((L: Leg, P: Pts) => Pt) | null }
const POSE = ["crouch", "sit", "stretch", "loaf", "curl", "headDown", "wiggle", "hang"] as const;
type PoseKey = (typeof POSE)[number];
type Cat = Me & {
  ground: boolean; perch: Perch | null; wantPerch: Element | null; held: boolean; gallop?: number; sleeping?: boolean;
  sp: Record<PoseKey | "headTilt" | "headTurn" | "squash" | "breathe" | "earL" | "earR", Spring>;
  climb: { el: Element; done: boolean } | null; rot: Spring;
  tongue: boolean; legs: Leg[]; tail: { a: number[]; v: number[] }; mood: string; gait: number; touched: number;
};

export const make: Make = (c) => {
  const { g, me, follow, hold, wait, until, bit, perchOf, poke } = c;
  /* ═══ The ball of yarn, and its thread ═══ */
  const ball: { x: number; y: number; r: number; vx: number; vy: number; rot: number; on: boolean; thread: { x: number; y: number; px: number; py: number }[] } = { x: 300, y: g.GROUND - 7, r: 7, vx: 0, vy: 0, rot: 0, on: true, thread: [] };
  for (let i = 0; i < 14; i++) ball.thread.push({ x: ball.x - i * 3, y: g.GROUND, px: ball.x - i * 3, py: g.GROUND });
  function stepBall(dt: number) {
    ball.vy += 900 * dt;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (ball.y > g.GROUND - ball.r) { ball.y = g.GROUND - ball.r; ball.vy *= -0.38; if (Math.abs(ball.vy) < 30) ball.vy = 0; ball.vx *= Math.pow(0.35, dt); }
    if (ball.x < ball.r + 4) { ball.x = ball.r + 4; ball.vx = Math.abs(ball.vx) * 0.6; }
    if (ball.x > g.W - ball.r - 4) { ball.x = g.W - ball.r - 4; ball.vx = -Math.abs(ball.vx) * 0.6; }
    ball.rot += (ball.vx * dt) / ball.r;
    // the thread: a little rope, its head on the ball, lying on the floor
    const t = ball.thread;
    t[0].x = ball.x + Math.cos(ball.rot + 2.2) * ball.r; t[0].y = ball.y + Math.sin(ball.rot + 2.2) * ball.r;
    for (let i = 1; i < t.length; i++) { const p = t[i], vx = (p.x - p.px) * 0.92, vy = (p.y - p.py) * 0.92; p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + 900 * dt * dt; if (p.y > g.GROUND) { p.y = g.GROUND; p.px = p.x - vx * 0.5; } }
    for (let k = 0; k < 3; k++) for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, e = (d - 3.4) / d; if (i > 1) { a.x += dx * e * 0.5; a.y += dy * e * 0.5; } b.x -= dx * e * (i > 1 ? 0.5 : 1); b.y -= dy * e * (i > 1 ? 0.5 : 1); }
  }
  function drawBall(): string {
    const c = Math.cos(ball.rot), s = Math.sin(ball.rot), r = ball.r;
    const arc = (k: number) => `M${n(-r * 0.9 * c - k * s)} ${n(-r * 0.9 * s + k * c)} Q${n(-k * 1.6 * s)} ${n(k * 1.6 * c)} ${n(r * 0.9 * c - k * s)} ${n(r * 0.9 * s + k * c)}`;
    return `<path class="thread" d="M${ball.thread.map((p) => `${n(p.x)} ${n(p.y)}`).join(" L")}"/>` +
      `<g transform="translate(${n(ball.x)} ${n(ball.y)})"><circle class="tln bd" r="${r}"/><circle class="tgl" r="${r}"/><path class="tln thin" d="${arc(-3)} ${arc(0)} ${arc(3)}"/></g>`;
  }

  /* ═══ His mischief's things: a dropping (hidden), a hairball, letters fallen off a bubble ═══ */
  const poo = { x: 0, y: 0, k: 0 };
  const fur = { x: 0, y: 0, vx: 0, vy: 0, rot: 0, t: 99 };
  const fallen: { ch: string; x: number; y: number; vx: number; vy: number; rot: number; t: number }[] = [];
  function stepThings(dt: number) {
    if (fur.t < 9) {
      fur.t += dt; fur.vy += 900 * dt; fur.x += fur.vx * dt; fur.y += fur.vy * dt;
      if (fur.y > g.GROUND - 4) { fur.y = g.GROUND - 4; fur.vy *= -0.3; fur.vx *= Math.pow(0.15, dt); }
      fur.rot += (fur.vx * dt) / 4;
    }
    for (let i = fallen.length - 1; i >= 0; i--) {
      const l = fallen[i];
      l.t += dt; l.vy += 1000 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.rot += l.vx * dt * 2;
      if (l.y > g.GROUND - 2) { l.y = g.GROUND - 2; l.vy = Math.abs(l.vy) > 90 ? -l.vy * 0.35 : 0; l.vx *= 0.6; }
      if (l.t > 5) fallen.splice(i, 1);
    }
  }
  function drawThings(): string {
    let out = "";
    if (poo.k > 0.02) { // a little swirl, three rounds
      const { x, y } = poo, o = Math.min(1, poo.k);
      out += `<path class="tln" opacity="${o.toFixed(2)}" d="M${n(x - 6)} ${n(y)} q6 -1 12 0 q-1 -4 -6 -4 q-5 0 -5 3 M${n(x - 4)} ${n(y - 4)} q4 -5 8 0 M${n(x - 2)} ${n(y - 7)} q2 -4 4 0"/>`;
    }
    if (fur.t < 9) { // a fuzzy little ball
      const o = Math.max(0, 1 - Math.max(0, fur.t - 6) / 3), hairs = [0, 1, 2, 3, 4, 5, 6].map((k) => { const a = fur.rot + k * 0.9; return `M${n(fur.x + Math.cos(a) * 3.6)} ${n(fur.y + Math.sin(a) * 3.6)} l${n(Math.cos(a) * 2.6)} ${n(Math.sin(a) * 2.6)}`; }).join(" ");
      out += `<g opacity="${o.toFixed(2)}"><circle class="tln" cx="${n(fur.x)}" cy="${n(fur.y)}" r="3.8"/><path class="tln thin" d="${hairs}"/></g>`;
    }
    for (const l of fallen) out += `<text class="fl" font-size="13" text-anchor="middle" opacity="${Math.max(0, Math.min(1, 5 - l.t)).toFixed(2)}" transform="translate(${n(l.x)} ${n(l.y)}) rotate(${n(l.rot)})">${l.ch.replace(/[<>&"]/g, "")}</text>`;
    return out;
  }

  /* ═══ Miko: his body, his pose, his legs, his tail ═══ */

  const cat: Cat = Object.assign(me, {
    x: 210, y: g.GROUND, vx: 0, vy: 0, ground: true, face: 1, held: false,
    fv: new Spring(1, 260, 26),          // visible facing (−1…1): he turns, he does not flip
    sp: { crouch: new Spring(0), sit: new Spring(0), stretch: new Spring(0), loaf: new Spring(0), curl: new Spring(0), hang: new Spring(0, 60, 12),
          headDown: new Spring(0), headTilt: new Spring(0, 70, 10), headTurn: new Spring(0, 60, 11), squash: new Spring(0, 220, 14), wiggle: new Spring(0, 160, 10),
          breathe: new Spring(0), earL: new Spring(0, 200, 9), earR: new Spring(0, 200, 9) },
    look: { x: 300, y: g.GROUND - 30 }, eyes: "open", mouth: "cat", tongue: false, blinkAt: 2, blinking: 0, blinkOpen: 1,
    tail: { a: Array(9).fill(0), v: Array(9).fill(0) }, mood: "up", gait: 0, paw: {},
    sleepy: 0, touched: 0, wantPerch: null as Element | null, perch: null as Perch | null, legs: [] as Leg[], climb: null as Cat["climb"], rot: new Spring(0, 70, 14),
  });
  cat.fv = new Spring(1, 260, 26);
  // (climb: up a bubble from behind, his whole body turned up: his walk becomes a climb; rot: that turn)
  // legs: front/back, near/far
  for (const [front, near] of [[1, 1], [1, 0], [0, 1], [0, 0]]) cat.legs.push({ front, near, fx: cat.x + (front ? 9 : -11) + (near ? 0 : 3), fy: g.GROUND, sx: 0, sy: 0, tx: 0, ty: 0, t: 1, step: false, override: null });

  /** The body's key points from the pose (world px), with the visible facing f. */
  function bodyPoints(): Pts {
    const s = cat.sp, f = cat.fv.v, sq = s.squash.v;
    const crouch = s.crouch.v, sit = s.sit.v, st = s.stretch.v, loaf = s.loaf.v, curl = s.curl.v;
    let rearH = 17 - crouch * 7 - sit * 10 + st * 4 - loaf * 9 - curl * 10;
    let frontH = 17 - crouch * 6 + sit * 6 - st * 11 - loaf * 9 - curl * 10;
    rearH *= 1 - sq * 0.25; frontH *= 1 - sq * 0.25;
    if (cat.ground && !cat.held) { // the body rides its legs: a bob at a walk, a rocking spine in a gallop
      const g = 2 * Math.PI * cat.gait, sp = clamp(Math.abs(cat.vx) / 60, 0, 1), gal = cat.gallop || 0;
      rearH += Math.sin(g * 2) * 0.7 * sp * (1 - gal) + Math.sin(g) * 3 * gal;
      frontH += Math.sin(g * 2 + 1) * 0.7 * sp * (1 - gal) - Math.sin(g) * 3 * gal;
    }
    const len = 13 + st * 3 - curl * 6 - sit * 2;
    const wig = s.wiggle.v;
    const R = [cat.x - f * len + wig * f * 0.6, cat.y - rearH - Math.abs(wig) * 0.2 + s.breathe.v * 0.6];
    const F = [cat.x + f * (len - 2), cat.y - frontH + s.breathe.v * 0.4];
    const hd = s.headDown.v, ht = s.headTurn.v;
    const head = [F[0] + f * (8 - hd * 2 + curl * -14) + ht * 2, F[1] - 13 + hd * 13 + sit * -2 + curl * 10 + st * 3];
    return { R: R as Pt, F: F as Pt, head: head as Pt, f, rearH, frontH };
  }

  /* ── Legs: planted on the ground, stepping in diagonal pairs ── */
  function surfaceAt(x: number) { // the floor under him: his perch, or the ground (or the bubble he climbs)
    if (cat.climb) return cat.y;
    if (cat.perch && x > cat.perch.left - 2 && x < cat.perch.right + 2) return cat.perch.y;
    return g.GROUND;
  }
  function stepLegs(dt: number, P: Pts) {
    const speed = cat.climb && !cat.climb.done ? 42 : Math.abs(cat.vx), f = P.f;
    cat.gait = (cat.gait + (cat.ground ? speed * dt / (4 * (6 + speed * 0.07)) : 0)) % 1;
    cat.gallop = lerp(cat.gallop || 0, speed > 95 ? 1 : 0, 1 - Math.exp(-dt * 5));
    for (const [i, L] of cat.legs.entries()) {
      const anchor = L.front ? P.F : P.R;
      const ax = anchor[0] + (L.near ? 0 : f * 2.5);
      const base = L.front ? f * 1 : -f * 1;
      if (L.override) { const o = L.override(L, P); L.fx = lerp(L.fx, o[0], 0.45); L.fy = lerp(L.fy, o[1], 0.45); L.step = false; continue; }
      if (cat.held && toHeader) { // sitting on the header's photo: feet tucked under him
        const tx = ax + (L.front ? f * 1.5 : f * 4);
        L.fx = lerp(L.fx, tx, 0.4); L.fy = lerp(L.fy, cat.y, 0.4); L.step = false; continue;
      }
      if (!cat.ground || cat.held) { // hanging: the feet fall under the body, a little behind
        const hx = ax - cat.vx * 0.02 - (cat.held ? 0 : f * 2), hy = anchor[1] + (L.front ? 15 : 17);
        L.fx = lerp(L.fx, hx, 0.35); L.fy = lerp(L.fy, hy, 0.35); L.step = false; continue;
      }
      const gy = surfaceAt(cat.x + (ax - cat.x) * S); // (where the foot is drawn: his body is scaled round his feet)
      if (cat.sp.sit.v > 0.5 || cat.sp.loaf.v > 0.5 || cat.sp.curl.v > 0.5) { // sitting: feet tucked, still
        const tx = ax + (L.front ? f * 1.5 : f * 4), ty = gy;
        L.fx = lerp(L.fx, tx, 0.25); L.fy = lerp(L.fy, ty, 0.25); L.step = false; continue;
      }
      // the gait: each foot on its own cycle, its pace from his speed (no foot slides, none lags)
      const run = cat.gallop, amp = clamp(speed / 18, 0, 1);
      const half = 6 + speed * 0.07;                                     // half a stride
      const off = lerp([0.25, 0.75, 0, 0.5][i], [0.5, 0.6, 0, 0.1][i], run); // walk: one after the other; gallop: hind pair, then front pair
      const ph = 2 * Math.PI * (cat.gait + off), dir = Math.sign(cat.vx || f);
      const lift = (2.6 + speed * 0.03) * Math.max(0, Math.sin(ph));
      const tx = ax + base + dir * -half * Math.cos(ph) * amp, ty = gy - lift * amp;
      L.fx = lerp(L.fx, tx, amp > 0.05 ? 0.8 : 0.3); L.fy = lerp(L.fy, ty, amp > 0.05 ? 0.8 : 0.3);
    }
  }
  function drawLeg(L: Leg, P: Pts) {
    const f = P.f, anchor = L.front ? P.F : P.R;
    const ax = anchor[0] + (L.near ? 0 : f * 2.5), ay = anchor[1] + 4;
    const l1 = L.front ? 6.1 : 6.3, l2 = L.front ? 6.1 : 6.3; // (about the height under him: legs almost straight, a cat's, not bent like a frog's)
    const [kx, ky, fx, fy] = ik(ax, ay, L.fx, L.fy - 1.5, l1, l2, (L.front ? 1 : -1) * Math.sign(f || 1) * (L.front ? 1 : 1));
    const d = `M${ax.toFixed(1)} ${ay.toFixed(1)} L${kx.toFixed(1)} ${ky.toFixed(1)} L${fx.toFixed(1)} ${fy.toFixed(1)}`;
    const cls = L.near ? "" : " far";
    const haunch = !L.front && L.near && cat.sp.curl.v < 0.5
      ? `<ellipse class="ln gl" cx="${(ax + f * 1.5).toFixed(1)}" cy="${(ay - 1 + cat.sp.sit.v * 2).toFixed(1)}" rx="${(6.8 + cat.sp.sit.v * 1.5).toFixed(1)}" ry="${(7.8 - cat.sp.sit.v).toFixed(1)}" transform="rotate(${(-f * 20).toFixed(0)} ${(ax + f * 1.5).toFixed(1)} ${(ay - 1).toFixed(1)})"/>` : "";
    return `<g class="${cls}"><path class="leg" stroke-width="7.6" d="${d}"/><path class="legin" stroke-width="3.6" d="${d}"/>` +
      `<ellipse class="ln gl" cx="${(fx + f * 1.4).toFixed(1)}" cy="${(fy + 0.3).toFixed(1)}" rx="3.9" ry="2.4"/>${haunch}</g>`;
  }

  /* ── The tail: nine springs, each a little later than the one before ── */
  const TAIL_SEG = 4.3;
  function tailTargets(t: number) { // per segment, its angle (0 = straight back, + = up), for his mood
    const m = cat.mood, n = 9, out = [];
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      let a;
      if (m === "up") a = 1.35 - k * 0.2 + (k > 0.7 ? (k - 0.7) * 3.2 : 0) + Math.sin(t * 1.6 + i * 0.45) * 0.08;       // proud, hooked tip
      else if (m === "low") a = 0.15 - k * 0.1 + (k > 0.7 ? Math.sin(t * 9) * 0.5 * (k - 0.6) : 0);                      // hunting, tip twitching
      else if (m === "wrap") a = -0.9 - k * 2.6;                                                                       // sitting: round the feet
      else if (m === "curl") a = -1.3 - k * 3.4;                                                                       // asleep: round the body
      else if (m === "swish") a = 0.6 + Math.sin(t * 4 + i * 0.5) * 0.55 * k;                                          // annoyed / playing
      else if (m === "hang") a = -1.5 + Math.sin(t * 2.2 + i * 0.4) * 0.25 * k;                                        // held: hanging down
      else a = 0.9 + Math.sin(t * 2 + i * 0.4) * 0.18 * k;
      out.push(a);
    }
    return out;
  }
  function stepTail(dt: number, t: number) {
    const T = cat.tail, targ = tailTargets(t);
    for (let i = 0; i < T.a.length; i++) {
      const k = 70 - i * 6, d = 9 - i * 0.4;
      const drag = -cat.vx * 0.0025 * i - cat.vy * 0.0015 * i * Math.sign(cat.fv.v || 1);
      const acc = k * (targ[i] + drag - T.a[i]) - d * T.v[i];
      T.v[i] += acc * dt; T.a[i] += T.v[i] * dt;
    }
  }
  function drawTail(P: Pts) {
    const f = P.f, back = f >= 0 ? Math.PI : 0, sgn = f >= 0 ? 1 : -1;
    let x = P.R[0] - f * 4, y = P.R[1] - 1;
    const pts = [[x, y]];
    for (const a of cat.tail.a) { const w = back + sgn * a; x += Math.cos(w) * TAIL_SEG * Math.max(0.35, Math.abs(f)) ; y += Math.sin(w) * TAIL_SEG; pts.push([x, y]); }
    const d = "M" + pts.map((p) => p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" L");
    return `<path class="leg" stroke-width="5.4" d="${d}"/><path class="legin" stroke-width="2" d="${d}"/>`;
  }

  /* ── The head: it looks, blinks, its ears move ── */
  function drawHead(P: Pts) {
    const [hx, hy] = P.head, f = P.f, s = cat.sp, tilt = s.headTilt.v + s.headDown.v * 6 * Math.sign(f || 1);
    const lx = clamp((cat.look.x - hx) / 60, -1, 1), ly = clamp((cat.look.y - hy) / 60, -1, 1);
    const faceX = f * 2.2 + lx * 1.6; // the face turns with him (and toward what he looks at)
    // the neon cat's ears (the start-up screen): tall, pointed, an inner line; they twitch on springs
    const ear = (side: number, sp: Spring) => {
      const bx = side * 6.4 + faceX * 0.3, tw = sp.v, tipX = bx + side * 1.6 + side * tw * 2, tipY = -21 + Math.abs(tw) * 3.5;
      return `<path class="ln gl" d="M${n(bx - side * 4.2)} -7 L${n(tipX)} ${n(tipY)} L${n(bx + side * 5)} -4"/>` +
        `<path class="ln thin" d="M${n(bx - side * 1.6)} -8.5 L${n(tipX - side * 0.2)} ${n(tipY + 5)} L${n(bx + side * 2.6)} -6.5"/>`;
    };
    // His eyes, as WuOS's Miko has them: two soft ovals (no shine, no pupil), a blink that squeezes
    // them shut, ∩ arcs when shut or happy; open wide, they grow a little taller.
    let eyes = "";
    const open = clamp((cat.eyes === "wide" ? 1.15 : 1) * cat.blinkOpen, 0, 1.15);
    for (const side of [-1, 1]) {
      const x = side * 4.2 + faceX + lx * 0.8, y = -0.4 + ly * 0.8;
      if (cat.eyes === "happy") eyes += `<path class="ln" stroke-width="1.5" d="M${(x - 2.1).toFixed(1)} ${(y + 0.4).toFixed(1)} q2.1 -2.5 4.2 0"/>`;
      else if (cat.eyes === "closed" || open < 0.2) eyes += `<path class="ln" stroke-width="1.5" d="M${(x - 1.7).toFixed(1)} ${y.toFixed(1)} q1.7 -1.7 3.4 0"/>`;
      else eyes += `<ellipse class="ey" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="1.5" ry="${(1.9 * open).toFixed(2)}"/>`;
    }
    const mx = faceX * 0.9, my = 4.4;
    let mouth = cat.mouth === "yawn" ? `<ellipse class="ln gl" cx="${mx.toFixed(1)}" cy="${(my + 1.6).toFixed(1)}" rx="2.2" ry="3"/>`
      : `<path class="ln" stroke-width="1.3" d="M${(mx - 3).toFixed(1)} ${my} q1.5 1.6 3 0 q1.5 1.6 3 0"/>`;
    if (cat.tongue) mouth += `<ellipse cx="${(mx + f * 0.6).toFixed(1)}" cy="${(my + 2).toFixed(1)}" rx="1.3" ry="1.7" class="ck"/>`;
    const nose = `<path class="fl" d="M${(mx - 1.1).toFixed(1)} ${(my - 1.8).toFixed(1)} h2.2 l-1.1 1.3 z"/>`;
    const whisk = `<path class="ln thin" d="M${(mx - 5).toFixed(1)} ${(my - 0.6).toFixed(1)} h-7 M${(mx - 5).toFixed(1)} ${(my + 1.2).toFixed(1)} l-6.5 1.8 M${(mx + 5).toFixed(1)} ${(my - 0.6).toFixed(1)} h7 M${(mx + 5).toFixed(1)} ${(my + 1.2).toFixed(1)} l6.5 1.8"/>`;
    const cheeks = cat.eyes === "happy" || cat.eyes === "closed" ? `<ellipse class="ck" cx="${(mx - 6.5).toFixed(1)}" cy="${(my - 0.4).toFixed(1)}" rx="2.4" ry="1.4"/><ellipse class="ck" cx="${(mx + 6.5).toFixed(1)}" cy="${(my - 0.4).toFixed(1)}" rx="2.4" ry="1.4"/>` : "";
    return `<g transform="translate(${hx.toFixed(1)} ${hy.toFixed(1)}) rotate(${tilt.toFixed(1)})">` +
      ear(-1, s.earL) + ear(1, s.earR) +
      `<path class="ln gl" d="M-11.4 -3 Q-12.6 7.6 -4.6 9.8 Q0 11 4.6 9.8 Q12.6 7.6 11.4 -3 Q10.6 -9.6 0 -10.2 Q-10.6 -9.6 -11.4 -3 Z"/>` + cheeks + eyes + nose + mouth + whisk + `</g>`;
  }
  function drawTorso(P: Pts) {
    const [rx, ry] = P.R, [fx, fy] = P.F;
    const cx = (rx + fx) / 2, cy = (ry + fy) / 2, ang = Math.atan2(fy - ry, fx - rx) * 180 / Math.PI;
    const len = Math.hypot(fx - rx, fy - ry), sq = cat.sp.squash.v;
    const rxl = len / 2 + 8.5 + sq * 2, ryl = 9.5 - sq * 1.2 + cat.sp.curl.v * 2 + cat.sp.breathe.v * 0.5;
    return `<ellipse class="ln gl" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${Math.max(rxl, 9).toFixed(1)}" ry="${ryl.toFixed(1)}" transform="rotate(${(ang + (P.f < 0 ? 180 : 0)).toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`;
  }
  function draw() {
    const P = bodyPoints();
    const farLegs = cat.legs.filter((L) => !L.near), nearLegs = cat.legs.filter((L) => L.near);
    const curling = cat.sp.curl.v > 0.6 || cat.sp.loaf.v > 0.6;
    const body = (curling ? "" : farLegs.map((L) => drawLeg(L, P)).join("")) + drawTail(P) + drawTorso(P) + (curling ? "" : nearLegs.map((L) => drawLeg(L, P)).join("")) + drawHead(P);
    const turned = Math.abs(cat.rot.v) > 0.5 ? `<g transform="rotate(${n(cat.rot.v)} ${n(cat.x)} ${n(cat.y)})">${body}</g>` : body;
    const rig = `<g transform="translate(${n(cat.x)} ${n(cat.y)}) scale(${S}) translate(${n(-cat.x)} ${n(-cat.y)})">${turned}</g>`;
    const sy = surfaceAt(cat.x), air = clamp((sy - cat.y) / 80, 0, 1);
    const sh = cat.climb || hangOn ? "" : `<ellipse class="shadow" cx="${n(cat.x)}" cy="${n(sy + 1)}" rx="${n(19 * S * (1 - air * 0.5))}" ry="${n(2.6 * (1 - air * 0.5))}" opacity="${(0.35 * (1 - air)).toFixed(2)}"/>`;
    return { shadow: sh, back: drawBall() + drawThings(), rig, front: "" };
  }

  /* ═══ His body in the world: moving, jumping, landing ═══ */
  let target: number | null = null, speedWanted = 45;
  /** Carried up onto the header's photo (T_photo): he sits there, he does not hang. */
  let toHeader = false;
  /** Hanging by his front paws from a bubble's top corner, his body in the free space beside it. */
  let hangOn: { el: Element; side: number } | null = null;
  function stepBody(dt: number) {
    if (cat.held) { follow(dt, 140, 18); return; }
    if (hangOn) {
      const q = perchOf(hangOn.el);
      if (!q) { hangOn = null; cat.ground = false; cat.vy = 0; return; }
      cat.ground = false; cat.vx = cat.vy = 0;
      cat.x = (hangOn.side > 0 ? q.right + 13 : q.left - 13); cat.y = q.y + 34 * S;
      return;
    }
    if (cat.climb) { // up the bubble, behind it, until his head is over its top
      const q = perchOf(cat.climb.el);
      if (!q) { cat.climb = null; cat.rot.t = 0; cat.ground = false; cat.vy = 0; return; }
      cat.vx = cat.vy = 0; cat.ground = true;
      if (cat.y > q.y + 8) cat.y -= 42 * dt;
      else cat.climb.done = true;
      return;
    }
    if (cat.perch) { // his bubble, where it is now (the list scrolls); gone from the screen: he falls
      const q = perchOf(cat.perch.el);
      if (q) cat.perch = q;
      else { cat.perch = null; if (cat.ground) { cat.ground = false; cat.vy = 0; } }
    }
    if (cat.ground) {
      if (target !== null) {
        const dx = target - cat.x, dist = Math.abs(dx);
        const want = dist < 2 ? 0 : Math.sign(dx) * Math.min(speedWanted, dist * 3.2 + 8);
        cat.vx = lerp(cat.vx, want, 1 - Math.exp(-dt * 6));
        if (Math.abs(dx) > 1.5) cat.face = Math.sign(dx);
      } else cat.vx = lerp(cat.vx, 0, 1 - Math.exp(-dt * 8));
      cat.x += cat.vx * dt;
      if (cat.perch && (cat.x < cat.perch.x0 - 2 || cat.x > cat.perch.x1 + 2)) { cat.ground = false; cat.vy = 0; cat.perch = null; } // off the edge: he falls
      cat.y = surfaceAt(cat.x);
    } else {
      cat.vy += G * dt; cat.x += cat.vx * dt; cat.y += cat.vy * dt;
      // landing: on a perch (from above), or the ground
      if (cat.vy > 0) {
        for (const p of g.PR) if (cat.x > p.x0 && cat.x < p.x1 && cat.y >= p.y && cat.y - cat.vy * dt <= p.y + 1 && cat.wantPerch === p.el) { land(p); return; }
        if (cat.y >= g.GROUND) land(null);
      }
    }
    cat.x = clamp(cat.x, 22, g.W - 22);
  }
  function land(p: Perch | null) {
    if (cat.vy > 260) poke(cat.x, cat.y); // (a real jump: my scene feels it)
    cat.ground = true; cat.perch = p; cat.y = p ? p.y : g.GROUND;
    cat.sp.squash.kick(Math.min(9, cat.vy * 0.012)); cat.vy = 0; cat.vx *= 0.3; cat.wantPerch = null;
    for (const L of cat.legs) { L.fy = cat.y; L.step = false; }
  }
  function jumpTo(x: number, y: number, el: Element | null, apex = 46) { // a real arc: up first, down onto it
    const dy = y - cat.y, up = Math.max(apex, -dy + apex * 0.6);
    const vy = -Math.sqrt(2 * G * up), tUp = -vy / G, tDown = Math.sqrt(Math.max(0.001, 2 * (up + dy) / G));
    cat.vy = vy; cat.vx = (x - cat.x) / (tUp + tDown); cat.ground = false; cat.perch = null; cat.wantPerch = el; cat.face = Math.sign(cat.vx) || cat.face;
    cat.sp.squash.kick(-4);
  }

  /* ═══ What he does: little programs, one image at a time ═══ */
  function pose(p: Partial<Record<PoseKey, number>>) { const s = cat.sp; for (const k of POSE) s[k].t = p[k] ?? 0; }
  function face(e: string, m = "cat") { cat.eyes = e; cat.mouth = m; }
  function* walkTo(x: number, speed = 45): Gen { speedWanted = speed; target = clamp(x, 26, g.W - 26); pose({}); yield* until(() => Math.abs(cat.x - (target ?? cat.x)) < 2 && Math.abs(cat.vx) < 6, 12); target = null; }
  function* turnHead(x: number, y: number, s = 0.6): Gen { cat.look.x = x; cat.look.y = y; yield* wait(s); }
  function* B_walk(): Gen {
    cat.mood = "up"; face("open");
    const to = cat.perch ? freeOn(g, cat.perch.x0, cat.perch.x1, cat.perch.y, 40) : freeOn(g, 40, g.W - 40, g.GROUND, 40); // (where he is seen)
    cat.look.x = to + cat.face * 40; cat.look.y = cat.y - 20;
    yield* walkTo(to, rnd(32, 52));
    yield* turnHead(cat.x + rnd(-80, 80), cat.y - rnd(10, 80), rnd(0.5, 1.2));
  }
  function* B_sit(long = rnd(2.5, 5)): Gen {
    target = null; cat.mood = "wrap"; pose({ sit: 1 });
    yield* wait(0.5);
    let t = 0;
    while (t < long) {
      if (Math.random() < 0.02) { const e = Math.random() < 0.5 ? cat.sp.earL : cat.sp.earR; e.kick(rnd(-40, 40)); }   // an ear flicks
      if (Math.random() < 0.012) { face("closed"); yield* wait(0.9); face("open"); }                                        // a slow blink: he likes you
      if (Math.random() < 0.02) { cat.look.x = rnd(0, g.W); cat.look.y = rnd(0, g.H); }
      t += yield;
    }
  }
  function* B_groom(): Gen {
    target = null; cat.mood = "wrap"; pose({ sit: 1 }); yield* wait(0.5);
    const paw = cat.legs[0];
    face("closed");
    paw.override = (_L, P) => [P.head[0] + P.f * 4, P.head[1] + 9];
    for (let i = 0; i < 5; i++) { cat.tongue = true; cat.sp.headDown.t = 0.55; yield* wait(0.22); cat.tongue = false; cat.sp.headDown.t = 0.2; yield* wait(0.2); }
    // the paw over the ear, twice
    for (let i = 0; i < 2; i++) {
      paw.override = (_L, P) => [P.head[0] + P.f * 1, P.head[1] - 8]; cat.sp.headTilt.t = -18 * cat.face; yield* wait(0.35);
      paw.override = (_L, P) => [P.head[0] + P.f * 5, P.head[1] + 6]; cat.sp.headTilt.t = 0; yield* wait(0.3);
    }
    paw.override = null; cat.sp.headDown.t = 0; face("open"); yield* wait(0.6);
  }
  function* B_stretch(): Gen {
    target = null; cat.mood = "up"; pose({ stretch: 1 });
    for (const L of cat.legs) if (L.front) L.override = (LL, P) => [P.F[0] + P.f * 14 + (LL.near ? 0 : 2), surfaceAt(cat.x)];
    yield* wait(0.5); face("closed", "yawn"); yield* wait(1.2); face("open");
    yield* wait(0.4); for (const L of cat.legs) L.override = null; pose({}); yield* wait(0.5);
  }
  function* B_knead(): Gen {
    target = null; cat.mood = "wrap"; pose({ loaf: 0.35, crouch: 0.4 }); face("happy");
    const fr = cat.legs.filter((L) => L.front);
    for (let i = 0; i < 10; i++) {
      const L = fr[i % 2];
      L.override = (_LL, P) => [P.F[0] + P.f * 4, surfaceAt(cat.x) - 4]; yield* wait(0.18);
      L.override = (_LL, P) => [P.F[0] + P.f * 4, surfaceAt(cat.x)]; yield* wait(0.14);
      if (i % 3 === 0) bit("rrr", cat.x + cat.face * 16, cat.y - 34);
    }
    for (const L of fr) L.override = null; face("open"); pose({});
  }
  function* B_ball(): Gen {
    if (cat.perch) yield* B_climbDown();
    cat.look.x = ball.x; cat.look.y = ball.y;
    // closer, low and slow
    cat.mood = "low"; pose({ crouch: 1, headDown: 0.2 }); face("wide");
    const side = ball.x > cat.x ? -1 : 1;
    yield* walkTo(ball.x + side * 70, 22);
    cat.face = Math.sign(ball.x - cat.x) || 1; cat.look.x = ball.x; cat.look.y = ball.y;
    // the bottom wiggle
    for (let i = 0; i < 7; i++) { cat.sp.wiggle.t = i % 2 ? 3 : -3; yield* wait(0.11); }
    cat.sp.wiggle.t = 0;
    // pounce
    pose({}); cat.mood = "up";
    jumpTo(ball.x - cat.face * 6, g.GROUND, null, 30);
    yield* until(() => cat.ground, 3);
    ball.vx = cat.face * rnd(140, 220); ball.vy = -rnd(60, 160);
    face("happy");
    // chase and bat, a few times
    for (let k = 0; k < 3; k++) {
      cat.mood = "swish"; face("wide");
      yield* walkTo(ball.x - Math.sign(ball.x - cat.x) * 16, 125);
      cat.face = Math.sign(ball.x - cat.x) || cat.face; cat.look.x = ball.x; cat.look.y = ball.y;
      const paw = cat.legs[0];
      paw.override = (_L, P) => [P.F[0] + P.f * 10, P.F[1] - 2]; yield* wait(0.12);
      paw.override = (_L, P) => [P.F[0] + P.f * 18, surfaceAt(cat.x) - 2]; yield* wait(0.08);
      if (Math.abs(ball.x - cat.x) < 34) { ball.vx = cat.face * rnd(120, 260); ball.vy = -rnd(30, 120); }
      paw.override = null; yield* wait(0.3);
    }
    face("happy"); cat.mood = "up"; yield* B_sit(1.5);
  }
  /** Up a bubble from behind (seen through it), over its top edge, and onto it. */
  function* B_climbBehind(): Gen {
    const ps = g.PR.filter((p) => p.y > g.GROUND - 280 && p.y < g.GROUND - 70 && p.right - p.left > 70);
    if (cat.perch || !ps.length) return yield* B_climb();
    const p = pick(ps), x = clamp(rnd(p.left + 26, p.right - 26), 30, g.W - 30);
    yield* walkTo(x, 55);
    cat.face = Math.random() < 0.5 ? 1 : -1; cat.mood = "low"; face("wide");
    cat.look.x = x; cat.look.y = p.y - 20;
    pose({ crouch: 0.6 }); yield* wait(0.3); pose({});
    cat.climb = { el: p.el, done: false }; cat.rot.t = -85 * cat.face;
    yield* until(() => !cat.climb || cat.climb.done, 10);
    const q = cat.climb ? perchOf(cat.climb.el) : null;
    if (!q) return;
    // over the top: he pulls himself up, and stands on it
    cat.climb = null; cat.rot.t = 0; cat.perch = q; cat.ground = true; cat.y = q.y; cat.x = clamp(cat.x + cat.face * 6, q.x0 + 4, q.x1 - 4);
    cat.sp.squash.kick(3); pose({ crouch: 0.7 }); cat.mood = "up"; face("happy"); yield* wait(0.35); pose({}); yield* wait(0.3); face("open");
  }
  /** From bubble to bubble: a crouch, a look, a jump, the next one, zigzagging. */
  function* B_parkour(): Gen {
    if (!cat.perch) yield* B_climbBehind();
    const seen = new Set<Element>();
    for (let k = 0; k < 3 && cat.perch; k++) {
      seen.add(cat.perch.el);
      const q = nextPerch(g, cat.perch, cat.x, cat.y, seen);
      if (!q) break;
      const tx = clamp(freeOn(g, q.x0 + 8, q.x1 - 8, q.y, 40), 26, g.W - 26);
      yield* walkTo(clamp(tx, cat.perch.x0 + 6, cat.perch.x1 - 6), 60);
      if (!cat.perch) break;
      cat.face = Math.sign(tx - cat.x) || cat.face; cat.look.x = tx; cat.look.y = q.y - 10; face("wide");
      pose({ crouch: 1 }); for (let i = 0; i < 3; i++) { cat.sp.wiggle.t = i % 2 ? 2 : -2; yield* wait(0.08); } cat.sp.wiggle.t = 0; pose({});
      const r0 = perchOf(q.el); if (!r0) break;
      jumpTo(tx, r0.y, r0.el, r0.y < cat.y ? 20 : 12); yield* until(() => cat.ground, 3);
      face("open"); yield* wait(0.25);
    }
  }
  function* B_climb(): Gen {
    const ps = g.PR.filter((p) => p.x1 - p.x0 > 50 && p.y > 40);
    const p = cat.perch ? null : pick(ps);
    if (!p) return yield* B_walk();
    cat.mood = "up"; face("wide");
    const under = clamp(lerp(p.x0, p.x1, Math.random() < 0.5 ? 0.15 : 0.85), 30, g.W - 30);
    yield* walkTo(under + (cat.x < under ? -38 : 38), 50);
    cat.face = Math.sign(under - cat.x) || 1;
    yield* turnHead(under, p.y - 10, 0.5);
    pose({ crouch: 1 }); for (let i = 0; i < 4; i++) { cat.sp.wiggle.t = i % 2 ? 2 : -2; yield* wait(0.09); } cat.sp.wiggle.t = 0;
    pose({}); jumpTo(under, p.y, p.el, 26);
    yield* until(() => cat.ground, 3);
    face("open");
    if (cat.perch) {
      yield* walkTo(rnd(cat.perch.x0 + 6, cat.perch.x1 - 6), 34);
      // to the edge, and sits with his paws over it
      const edge = Math.random() < 0.5 ? cat.perch.x0 + 4 : cat.perch.x1 - 4;
      yield* walkTo(edge, 30); cat.face = edge < (cat.perch.x0 + cat.perch.x1) / 2 ? -1 : 1;
      cat.mood = "hang"; pose({ sit: 1 });
      for (const L of cat.legs) if (L.front) L.override = (LL, P) => [P.F[0] + P.f * (6 + Math.sin(performance.now() / 300 + (LL.near ? 0 : 2)) * 2), cat.y + 12];
      cat.look.x = cat.x + cat.face * 60; cat.look.y = cat.y + 80;
      yield* wait(rnd(3, 5));
      for (const L of cat.legs) L.override = null; pose({});
    }
  }
  function* B_climbDown(): Gen {
    if (!cat.perch) return;
    const p = cat.perch, edge = cat.x < (p.x0 + p.x1) / 2 ? p.x0 : p.x1, dir = edge === p.x0 ? -1 : 1;
    yield* walkTo(edge - dir * 4, 34); cat.face = dir;
    yield* turnHead(cat.x + dir * 40, g.GROUND, 0.5);
    pose({ crouch: 0.6 }); yield* wait(0.25); pose({});
    jumpTo(clamp(cat.x + dir * 40, 26, g.W - 26), g.GROUND, null, 14);
    yield* until(() => cat.ground, 3);
  }
  function* B_zoomies(): Gen {
    if (cat.perch) yield* B_climbDown();
    cat.mood = "swish"; face("wide");
    for (let i = 0; i < 4; i++) {
      yield* walkTo(i % 2 ? 40 : g.W - 40, 170);
      if (Math.random() < 0.6) { jumpTo(cat.x - cat.face * 20, g.GROUND, null, 40); yield* until(() => cat.ground, 3); }
    }
    face("open"); cat.mood = "up";
  }
  function* B_sleep(): Gen {
    if (cat.perch) yield* B_climbDown();
    cat.mood = "up";
    yield* walkTo(Math.random() < 0.5 ? 46 : g.W - 46, 36);
    // turns round twice before lying down
    for (let i = 0; i < 2; i++) { cat.face *= -1; yield* wait(0.35); }
    pose({ curl: 1 }); cat.mood = "curl"; face("closed");
    let t = 0;
    while (t < 30 && cat.sleeping !== false) { cat.sp.breathe.t = Math.sin(t * 1.8) * 1; if (Math.random() < 0.012) bit("z", cat.x + cat.face * 10, cat.y - 22); t += yield; }
    cat.sleeping = undefined; face("open"); pose({ stretch: 0.8 }); yield* wait(0.8); pose({});
  }
  const BEHAVIOURS = { walk: B_walk, sit: B_sit, groom: B_groom, stretch: B_stretch, knead: B_knead, ball: B_ball, climb: B_climb, climbBehind: B_climbBehind, parkour: B_parkour, zoomies: B_zoomies, sleep: B_sleep };
  const LIFE: [string, number][] = [["walk", 4], ["sit", 3], ["groom", 2], ["stretch", 1.2], ["knead", 1], ["ball", 2.5], ["climb", 1.2], ["climbBehind", 2], ["parkour", 2], ["zoomies", 0.5]];
  /* ═══ What the conversation does to him ═══ */
  function* B_message(b: Element): Gen {
    face("wide"); cat.mood = "up"; pose({});
    cat.sp.earL.kick(-60); cat.sp.earR.kick(60);
    const r0 = perchOf(b); if (!r0) return;
    yield* turnHead((r0.left + r0.right) / 2, r0.y, 0.5);
    if (cat.perch) yield* B_climbDown();
    // runs to it, and jumps on it to see
    const p = g.PR.find((q) => q.el === b);
    if (p && p.y > 40) {
      const under = clamp(lerp(p.x0, p.x1, 0.5), 30, g.W - 30);
      yield* walkTo(under + (cat.x < under ? -36 : 36), 120);
      cat.face = Math.sign(under - cat.x) || 1; pose({ crouch: 0.8 }); yield* wait(0.2); pose({});
      jumpTo(under, p.y, p.el, 24); yield* until(() => cat.ground, 3);
      pose({ sit: 1 }); cat.mood = "wrap"; cat.look.x = cat.x + cat.face * 30; cat.look.y = cat.y + 30; face("open"); yield* wait(2.5);
    }
  }
  function* B_typing(): Gen {
    face("wide"); if (cat.perch) yield* B_climbDown();
    yield* walkTo(70, 60); cat.face = 1; pose({ sit: 1 }); cat.mood = "wrap"; cat.look.x = 60; cat.look.y = g.H + 20;
    for (let i = 0; i < 6; i++) { cat.sp.headTilt.t = (i % 2 ? 1 : -1) * 14; yield* wait(0.5); }
    cat.sp.headTilt.t = 0;
  }

  function* B_petted(): Gen {
    target = null; const wasAsleep = cat.sp.curl.v > 0.5;
    if (wasAsleep) { face("open"); cat.sp.earL.kick(50); yield* wait(0.4); }
    face("happy"); cat.mood = "up"; pose({ sit: 0.6 });
    for (let i = 0; i < 4; i++) { cat.sp.headTilt.t = (i % 2 ? 1 : -1) * 16; bit("rrr", cat.x + cat.face * 14, cat.y - 38); yield* wait(0.45); }
    cat.sp.headTilt.t = 0; pose({});
  }


  /* ═══ His mischief (« Miko revient »): never over a message's words ═══ */
  /** A point of the world, as his scaled body must reach it (his drawing is scaled round his feet). */
  const reach = (x: number, y: number): [number, number] => [cat.x + (x - cat.x) / S, cat.y + (y - cat.y) / S];
  const front = () => cat.legs.filter((L) => L.front), rear = () => cat.legs.filter((L) => !L.front);
  const free = (L: { override: unknown }[]) => { for (const l of L) l.override = null; };
  /** Where on that bubble's top he is seen whole (no other bubble over him), nearest `prefer`; null: nowhere. */
  function seenOn(p: Perch, prefer?: number): number | null {
    const xs = prefer === undefined ? [] : [prefer, prefer - 12, prefer + 12, prefer - 24, prefer + 24];
    for (let i = 0; i < 14; i++) xs.push(rnd(p.x0 + 10, p.x1 - 10));
    for (const x of xs) { const cx = clamp(x, p.x0 + 8, p.x1 - 8); if (!behind(g, cx, p.y - 1, 46 * S, 48 * S)) return cx; }
    return null;
  }
  /** A bubble low enough to reach, with room on its top to be seen there (theirs when he visits), and where. */
  function aPerch(list = g.PR, prefer?: (p: Perch) => number): { p: Perch; x: number } | null {
    const ps = list.filter((p) => p.x1 - p.x0 > 46 && p.y > 50 && p.y > g.GROUND - 300 && p.y < g.GROUND - 40);
    for (const p of ps.sort(() => Math.random() - 0.5)) {
      const want = prefer?.(p), x = seenOn(p, want);
      if (x !== null && (want === undefined || Math.abs(x - want) <= 24)) return { p, x };
    }
    return null;
  }
  /** No bubble but `except` in that box (x ± w/2, from top to bottom): he is seen whole there. */
  const clearBox = (x: number, top: number, bottom: number, w: number, except?: Element) =>
    !g.PR.some((o) => o.el !== except && x + w / 2 > o.left && x - w / 2 < o.right && bottom > o.y && top < o.bottom);
  /** Onto that bubble (from the floor, by a jump; from another, down first). */
  function* onto(p: Perch, x?: number): Gen {
    if (cat.perch?.el === p.el) return;
    if (cat.perch) yield* B_climbDown();
    const to = clamp(x ?? lerp(p.x0, p.x1, Math.random() < 0.5 ? 0.2 : 0.8), p.x0 + 8, p.x1 - 8);
    cat.mood = "up"; face("wide");
    yield* walkTo(clamp(to + (cat.x < to ? -38 : 38), 26, g.W - 26), 70);
    cat.face = Math.sign(to - cat.x) || 1; cat.look.x = to; cat.look.y = p.y - 10;
    pose({ crouch: 1 }); for (let i = 0; i < 3; i++) { cat.sp.wiggle.t = i % 2 ? 2 : -2; yield* wait(0.08); } cat.sp.wiggle.t = 0; pose({});
    const q = perchOf(p.el); if (!q) return;
    jumpTo(to, q.y, q.el, 22); yield* until(() => cat.ground, 3); face("open");
  }
  /** Where the free floor is (beside the bubbles' feet), near x. */
  const floorSpot = (x: number) => {
    for (let i = 0; i < 20; i++) { const t = clamp(x + rnd(-160, 160), 40, g.W - 40); if (clearBox(t, g.GROUND - 60 * S, g.GROUND, 70 * S)) return t; }
    return clamp(freeOn(g, 40, g.W - 40, g.GROUND, 50), 40, g.W - 40);
  };

  /** His claws: on the glass at the screen's edge, or on a bubble's top (three lines stay a moment). */
  function* T_scratch(): Gen {
    const at = Math.random() < 0.5 ? aPerch() : null;
    if (at) yield* onto(at.p, at.x);
    else { // the glass at an edge where the floor is free (not behind the last bubble)
      if (cat.perch) yield* B_climbDown();
      const sides = [-1, 1].filter((sd) => clearBox(sd < 0 ? 34 : g.W - 34, g.GROUND - 50 * S, g.GROUND, 40 * S));
      if (!sides.length) return yield* B_groom();
      const side = pick(sides); yield* walkTo(side < 0 ? 34 : g.W - 34, 70); cat.face = side;
    }
    const onBubble = !!cat.perch, wall = cat.face < 0 ? 6 : g.W - 6;
    cat.mood = "swish"; face("closed"); bit("hmm…", cat.x - cat.face * 6, cat.y - 52);
    pose({ stretch: onBubble ? 1 : 0.2, crouch: onBubble ? 0.2 : 0 });
    const [L1, L2] = front();
    for (let i = 0; i < 6; i++) {
      const up = i % 2 === 0, L = up ? L1 : L2;
      if (onBubble) { // claws dragged on the bubble's top, toward him
        const x0 = cat.x + cat.face * 22, y = cat.y;
        L.override = () => reach(x0 + cat.face * (up ? 6 : 2), y - 2); yield* wait(0.12);
        L.override = () => reach(x0 - cat.face * 2, y); if (i % 2) c.glass("line", x0 + cat.face * 8, y - 3 - i, x0 - cat.face * 4, y - 1 - i);
      } else { // standing up against the glass, claws down it
        const y0 = cat.y - 44 * S;
        L.override = () => reach(wall - cat.face * 4, y0 - (up ? 10 : 4)); yield* wait(0.12);
        L.override = () => reach(wall - cat.face * 4, y0 + 8); if (i % 2) c.glass("line", wall - cat.face * (3 + i), y0 - 12, wall - cat.face * (3 + i), y0 + 8);
      }
      if (!onBubble) { cat.sp.crouch.t = 0; cat.sp.stretch.t = 0; cat.sp.sit.t = 0.4; }
      yield* wait(0.16);
    }
    free(front()); pose({}); face("happy"); cat.mood = "up"; bit("😼", cat.x, cat.y - 50); yield* wait(0.8); face("open");
  }
  /** A letter of a message, eaten: he sits on its top, munches, licks his chops (the letter comes back). */
  function* T_eat(target?: Element): Gen {
    const tp = target ? perchOf(target) : null, tx = tp ? seenOn(tp, (tp.x0 + tp.x1) / 2) : null;
    const at = tp && tx !== null ? { p: tp, x: tx } : target ? null : aPerch(c.theirs().length ? c.theirs() : g.PR, (q) => (q.x0 + q.x1) / 2);
    if (!at) return;
    yield* onto(at.p, at.x);
    if (!cat.perch) return;
    cat.mood = "wrap"; pose({ crouch: 0.5 }); face("wide"); cat.look.x = cat.x + cat.face * 10; cat.look.y = cat.y + 20; yield* wait(0.4);
    const bite = c.rewrite(cat.perch.el, "patrick", 7, { letter: true });
    if (!bite) { pose({}); return; }
    face("closed", "yawn");
    for (let i = 0; i < 6; i++) {
      cat.sp.headDown.t = i % 2 ? 0.5 : 0.9; cat.mouth = i % 2 ? "cat" : "yawn"; yield* wait(0.16);
      if (i % 2) c.fx("dot", cat.x + cat.face * 14 * S, cat.y - 4, rnd(-40, 40), rnd(-60, -10), 0.6, 0.6);
    }
    cat.sp.headDown.t = 0; face("happy"); bit("miam", cat.x, cat.y - 52);
    cat.tongue = true; yield* wait(0.5); cat.tongue = false; yield* wait(0.2); cat.tongue = true; yield* wait(0.4); cat.tongue = false;
    pose({ sit: 1 }); cat.mood = "wrap"; face("open"); yield* wait(1);
  }
  /** A tiny dropping, on the free floor, and he covers it at once, kicking with his back paws. */
  function* T_poop(): Gen {
    if (cat.perch) yield* B_climbDown();
    yield* walkTo(floorSpot(cat.x), 45);
    cat.mood = "up"; face("closed"); pose({ sit: 0.55, crouch: 0.5 }); cat.look.x = cat.x + cat.face * 40; cat.look.y = cat.y - 30;
    bit("…", cat.x, cat.y - 50); yield* wait(1.2);
    poo.x = cat.x - cat.face * 20 * S; poo.y = g.GROUND; poo.k = 1;
    pose({}); face("open"); yield* wait(0.3);
    cat.face = Math.sign(cat.x - poo.x) || 1; // his back to it
    yield* walkTo(poo.x + cat.face * 22 * S, 30); cat.face = Math.sign(cat.x - poo.x) || 1;
    bit("pfff", cat.x + cat.face * 10, cat.y - 50);
    const [R1, R2] = rear();
    for (let i = 0; i < 6; i++) {
      const L = i % 2 ? R1 : R2;
      L.override = (_L, P) => reach(P.R[0] - P.f * 4 * S + 0, g.GROUND); yield* wait(0.08);
      L.override = (_L, P) => reach(P.R[0] - P.f * 18 * S, g.GROUND - 3); 
      for (let k = 0; k < 2; k++) c.fx("dot", poo.x + rnd(-6, 6), g.GROUND - 2, -cat.face * rnd(30, 90), rnd(-130, -50), 0.7, 0.55);
      poo.k -= 0.17; yield* wait(0.14);
    }
    poo.k = 0; free(rear()); face("happy"); cat.sp.headTilt.t = 10 * cat.face; bit("✨", cat.x, cat.y - 50); yield* wait(0.9); cat.sp.headTilt.t = 0; face("open");
  }
  /** A hairball: hunched, three heaves, he spits it out; it rolls away; much better. */
  function* T_hairball(): Gen {
    if (cat.perch) yield* B_climbDown();
    yield* walkTo(floorSpot(cat.x), 40);
    cat.mood = "low"; pose({ crouch: 1, loaf: 0.3 }); face("closed"); yield* wait(0.4);
    for (let i = 0; i < 3; i++) {
      cat.sp.headDown.t = 0.9; cat.sp.squash.kick(7); cat.mouth = "yawn"; bit(i < 2 ? "kof" : "khhh", cat.x + cat.face * 12, cat.y - 46); yield* wait(0.3);
      cat.sp.headDown.t = 0.3; cat.mouth = "cat"; yield* wait(0.32);
    }
    cat.sp.headDown.t = 1; cat.mouth = "yawn"; cat.sp.squash.kick(9); yield* wait(0.15);
    fur.x = cat.x + cat.face * 24 * S; fur.y = cat.y - 6; fur.vx = cat.face * rnd(110, 160); fur.vy = -60; fur.t = 0;
    cat.mouth = "cat"; pose({ sit: 1 }); cat.mood = "up"; cat.sp.headDown.t = 0; face("happy"); cat.look.x = fur.x + cat.face * 30; cat.look.y = g.GROUND;
    yield* wait(0.6); bit("ah, ça va mieux", cat.x, cat.y - 52); yield* wait(1.2); face("open");
  }
  /** Hanging from a bubble's top corner, his body in the free space beside it, his back legs kicking. */
  function* T_hang(): Gen {
    const room = (q: Perch, side: number) => { const x = side > 0 ? q.right + 13 : q.left - 13; return x > 24 && x < g.W - 24 && clearBox(x, q.y - 6, q.y + 58 * S, 40 * S, q.el); };
    const ps = g.PR.filter((q) => q.y > 60 && q.y < g.GROUND - 70 && W_side(q) && room(q, W_side(q)));
    if (!ps.length) return yield* T_scratch();
    const p = pick(ps), side = W_side(p);
    if (cat.perch) yield* B_climbDown();
    const cornerX = side > 0 ? p.right - 3 : p.left + 3, belowX = clamp(side > 0 ? p.right + 13 : p.left - 13, 24, g.W - 24);
    yield* walkTo(belowX - side * 20, 70); cat.face = -side; cat.look.x = cornerX; cat.look.y = p.y;
    pose({ crouch: 1 }); yield* wait(0.25); pose({});
    const q0 = perchOf(p.el); if (!q0) return;
    jumpTo(belowX, q0.y + 34 * S, null, 20); yield* wait(0.3);
    hangOn = { el: p.el, side }; cat.mood = "hang"; face("wide", "yawn");
    for (const L of front()) L.override = (LL) => { const q = perchOf(p.el); return q ? reach((side > 0 ? q.right - 3 : q.left + 3) - side * (LL.near ? 0 : 3), q.y + 1) : [cat.x, cat.y]; };
    for (const L of rear()) L.override = (LL, P) => reach(P.R[0] + Math.sin(performance.now() / 110 + (LL.near ? 0 : 1.6)) * 5, P.R[1] + 16 * S);
    bit("à l'aide !", cat.x + side * 14, cat.y - 64 * S); c.glass("knock", cornerX, p.y + 4);
    yield* wait(2.2); face("open", "cat"); bit("…", cat.x + side * 12, cat.y - 64 * S); yield* wait(0.8);
    free(front()); free(rear()); hangOn = null;
    const q = perchOf(p.el);
    if (q && Math.random() < 0.6) { // he pulls himself up onto it
      cat.perch = q; cat.ground = true; cat.y = q.y; cat.x = clamp(cornerX - side * 10, q.x0 + 4, q.x1 - 4); cat.face = -side;
      cat.sp.squash.kick(4); pose({ crouch: 0.7 }); face("happy"); bit("hop", cat.x, cat.y - 50); yield* wait(0.4); pose({});
    } else { cat.ground = false; cat.vy = 0; yield* until(() => cat.ground, 3); face("happy"); bit("même pas mal", cat.x, cat.y - 50); yield* wait(0.8); face("open"); }
  }
  /** The side of a bubble with room for him (the free space), 0: none. */
  function W_side(p: Perch): number { const l = p.left, r = g.W - p.right; return r > 40 && r >= l ? 1 : l > 40 ? -1 : 0; }
  /** The mess: sitting on a bubble's end, he pushes a letter of it, looking at you, until it falls off. */
  function* T_mess(target?: Element): Gen {
    const endOf = (q: Perch) => (W_side(q) >= 0 ? q.x1 - 6 : q.x0 + 6);
    const tp = target ? perchOf(target) : null, tx = tp ? seenOn(tp, endOf(tp)) : null;
    const at = tp && tx !== null ? { p: tp, x: tx } : target ? null : aPerch(c.theirs().length ? c.theirs() : g.PR, endOf);
    if (!at || Math.abs(at.x - endOf(at.p)) > 30) return; // (its end hidden under another one: not this time)
    const p = at.p, side = W_side(p) || 1, end = at.x;
    yield* onto(p, end);
    if (!cat.perch) return;
    yield* walkTo(end, 30); cat.face = side; pose({ sit: 1 }); cat.mood = "swish"; face("open");
    const paw = front()[0], text = cat.perch.el.textContent ?? "", letters = text.match(/\p{L}/gu) ?? ["♡"];
    for (let i = 0; i < 3; i++) {
      cat.look.x = cat.x - side * 10; cat.look.y = g.H + 40; // (at you)
      paw.override = (_L, P) => reach(P.F[0] + side * 10 * S, cat.y + 3); yield* wait(0.25);
      c.mark(cat.perch?.el ?? null, "cyb-wobble", 0.5);
      paw.override = null; bit(i < 2 ? "👀" : "…", cat.x - side * 8, cat.y - 52); yield* wait(0.6);
    }
    paw.override = (_L, P) => reach(P.F[0] + side * 14 * S, cat.y + 4);
    const off = c.rewrite(cat.perch.el, "patrick", 6, { letter: true });
    fallen.push({ ch: pick(letters), x: off ? off.x : end + side * 6, y: (off ? off.y : cat.y) + 6, vx: side * rnd(30, 70), vy: -60, rot: 0, t: 0 });
    yield* wait(0.2); paw.override = null; face("happy"); cat.look.x = fallen[fallen.length - 1].x; cat.look.y = g.GROUND;
    bit("oups 😸", cat.x - side * 8, cat.y - 52); yield* wait(1.4); face("open"); pose({});
  }
  /** On the header's photo, sitting there as if it were his. */
  function* T_photo(): Gen {
    toHeader = true; face("happy");
    yield* c.onHeader("photo", "sit", 3.5, () => { pose({ sit: 1 }); cat.mood = "wrap"; bit("c'est moi", cat.x, cat.y - 50); });
    toHeader = false; pose({}); face("open"); cat.ground = false; cat.vy = 0;
  }
  const TRICKS = { scratch: () => T_scratch(), eat: () => T_eat(), poop: () => T_poop(), hairball: () => T_hairball(), hang: () => T_hang(), mess: () => T_mess(), photo: () => T_photo() };
  const BH: Record<string, () => Gen> = BEHAVIOURS;
  const springs = Object.values(cat.sp); // (once: not a new list each image)
  return {
    life: LIFE, B: BH, toyHue: 330, extent: [58 * S, 42 * S, 2],
    /* ── His ways when he travels and meets the others ── */
    *goTo(x, y) {
      if (y > g.GROUND - 30) { if (cat.perch) yield* B_climbDown(); yield* walkTo(x, 90); return; }
      const p = g.PR.filter((q) => Math.abs(q.y - y) < 50 && q.x1 - q.x0 > 30).sort((a, b) => Math.abs((a.x0 + a.x1) / 2 - x) - Math.abs((b.x0 + b.x1) / 2 - x))[0];
      if (p) { yield* onto(p, x); return; }
      // up there (the header): one great leap, behind the bubbles all the way, to the top of his layer
      if (cat.perch) yield* B_climbDown();
      yield* walkTo(clamp(x + (cat.x < x ? -30 : 30), 26, g.W - 26), 90);
      cat.face = Math.sign(x - cat.x) || 1; cat.look.x = x; cat.look.y = 0; face("wide");
      pose({ crouch: 1 }); for (let i = 0; i < 4; i++) { cat.sp.wiggle.t = i % 2 ? 2 : -2; yield* wait(0.08); } cat.sp.wiggle.t = 0; pose({});
      jumpTo(x, y, null, 8); yield* until(() => cat.vy >= -40, 2); // (at the top of his leap: there the header takes him)
    },
    *stuck(side) { // up against the glass at that edge, claws on it, « miaou ? », then sulks with his back to it
      if (cat.perch) yield* B_climbDown();
      const wall = side < 0 ? 6 : g.W - 6;
      yield* walkTo(side < 0 ? 34 : g.W - 34, 90); cat.face = side; face("wide");
      pose({ sit: 0.4 });
      for (let i = 0; i < 4; i++) {
        const L = front()[i % 2];
        L.override = () => reach(wall - side * 4, cat.y - 52 * S - (i % 2 ? 4 : 10)); c.glass(i < 2 ? "palm" : "knock", wall - side * 3, cat.y - 52 * S); yield* wait(0.3);
        L.override = () => reach(wall - side * 4, cat.y - 40 * S); yield* wait(0.2);
      }
      bit("miaou ?", cat.x - side * 10, cat.y - 56); yield* wait(1);
      free(front()); pose({}); cat.face = -side; pose({ sit: 1 }); cat.mood = "wrap"; face("closed"); bit("pfff", cat.x, cat.y - 50); yield* wait(1.4);
      face("open"); yield* B_groom();
    },
    *prank(b) { yield* (Math.random() < 0.5 ? T_eat(b) : T_mess(b)); },
    *caught() { // ears flat, wide eyes, « mrrp ? », and off like a shot; then grooms, innocent
      for (const L of cat.legs) L.override = null; hangOn = null;
      face("wide"); cat.sp.earL.kick(-90); cat.sp.earR.kick(90); cat.sp.squash.kick(6); bit("mrrp ?", cat.x, cat.y - 50); yield* wait(0.6);
      if (cat.perch) yield* B_climbDown();
      cat.mood = "swish"; yield* walkTo(cat.x < g.W / 2 ? g.W - 50 : 50, 170);
      face("open"); yield* B_groom();
    },
    *play(o) { // he stalks the other one, wiggles, pounces beside it
      if (cat.perch) yield* B_climbDown();
      cat.mood = "low"; face("wide"); pose({ crouch: 1 }); cat.look.x = o.me.x; cat.look.y = o.me.y;
      yield* walkTo(clamp(o.me.x + (cat.x < o.me.x ? -60 : 60), 26, g.W - 26), 26);
      cat.face = Math.sign(o.me.x - cat.x) || 1;
      for (let i = 0; i < 6; i++) { cat.sp.wiggle.t = i % 2 ? 3 : -3; yield* wait(0.1); } cat.sp.wiggle.t = 0;
      pose({}); jumpTo(clamp(o.me.x - cat.face * 24, 26, g.W - 26), g.GROUND, null, 34); yield* until(() => cat.ground, 3);
      o.reach("bounce"); face("happy"); cat.mood = "up"; bit("hop !", cat.x, cat.y - 50); yield* wait(1); face("open");
    },
    *playedWith(kind: PlayKind, from) {
      cat.look.x = from.x; cat.look.y = from.y; cat.sp.earL.kick(-40); cat.sp.earR.kick(40);
      if (kind === "lullaby") { pose({ loaf: 1 }); face("closed"); for (let i = 0; i < 3; i++) { bit("z", cat.x + cat.face * 10, cat.y - 34); yield* wait(1); } face("wide"); pose({}); }
      else if (kind === "shower") { face("closed"); bit("pschh", cat.x, cat.y - 50); yield* wait(0.8); for (let i = 0; i < 6; i++) { cat.sp.squash.kick(i % 2 ? 6 : -6); cat.sp.headTilt.t = i % 2 ? 14 : -14; if (i % 2) c.fx("dot", cat.x, cat.y - 16, rnd(-120, 120), rnd(-120, 0), 0.5, 0.7); yield* wait(0.08); } cat.sp.headTilt.t = 0; bit("brr", cat.x, cat.y - 50); yield* wait(0.6); }
      else if (kind === "bounce") { if (cat.ground && !cat.perch) { jumpTo(cat.x - cat.face * 20, g.GROUND, null, 50); yield* until(() => cat.ground, 3); } face("happy"); }
      else if (kind === "letter") { pose({ sit: 1 }); face("happy"); bit("♡", cat.x, cat.y - 50); yield* wait(1.2); pose({}); }
      else { face("happy"); for (let i = 0; i < 3; i++) { const paw = front()[0]; paw.override = (_L, P) => reach(P.F[0] + P.f * 12 * S, P.F[1] - 14 * S); yield* wait(0.15); paw.override = null; yield* wait(0.2); } }
      face("open");
    },
    tricks: TRICKS,
    calm() { for (const L of cat.legs) L.override = null; hangOn = null; toHeader = false; cat.sleeping = undefined; target = null; if (cat.climb) { cat.climb = null; cat.rot.t = 0; cat.ground = false; cat.vy = 0; } },
    step(dt, t) {
      for (const s of springs) s.step(dt);
      cat.rot.step(dt);
      stepBody(dt);
      stepLegs(dt, bodyPoints());
      stepTail(dt, t);
      stepBall(dt);
      stepThings(dt);
      if (cat.held && !toHeader) cat.sp.hang.t = 1;
    },
    draw,
    hit: (x, y) => { const P = bodyPoints(), mx = cat.x + ((P.R[0] + P.F[0]) / 2 - cat.x) * S, my = cat.y + ((P.R[1] + P.F[1]) / 2 - 6 - cat.y) * S; return Math.hypot(x - mx, y - my) < 30 * S; },
    message: B_message,
    typing: B_typing,
    petted: B_petted,
    grab() { hangOn = null; cat.ground = false; cat.perch = null; if (toHeader) { pose({ sit: 1 }); cat.mood = "wrap"; return; } pose({ hang: 1 }); cat.mood = "hang"; face("wide"); },
    drag(x, y) { hold.x = x; hold.y = y + 30; },
    *droppedOn(bub) { // set down on a message: he jumps up onto it, sits, purrs
      cat.vx = cat.vy = 0; pose({}); cat.mood = "up"; cat.wantPerch = null;
      const p = perchOf(bub); if (!p) return;
      jumpTo(clamp(cat.x, p.x0 + 8, p.x1 - 8), p.y, bub, 16); yield* until(() => cat.ground, 3);
      pose({ sit: 1 }); cat.mood = "wrap"; face("happy");
      for (let i = 0; i < 3; i++) { bit("rrr", cat.x + cat.face * 14, cat.y - 36); yield* wait(0.6); }
      face("open"); pose({});
    },
    *drop() {
      cat.vx = clamp(cat.vx, -260, 260); cat.vy = clamp(cat.vy, -400, 250);
      cat.ground = false; pose({}); cat.mood = "up"; cat.wantPerch = null;
      yield* until(() => cat.ground, 4); face("open"); cat.sp.headTilt.t = 0; yield* wait(0.4);
    },
  };
};
