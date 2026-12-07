// @ts-nocheck: particle scenes, mostly GLSL; their typed boundary is SceneDef (sceneTypes.ts).
/**
 * The living scenes behind the conversation (Options → Scène vivante). Each listens to the
 * conversation (`on`): someone types, a message leaves or arrives, it is read, someone reacts or
 * answers, or nothing happens (the scene dozes off). All the movement is in the shaders; JS only
 * passes a few events (where, how old, what kind, whose side, how strong) and a few settings.
 * Colours: uA (my side), uB (theirs), uHi (the light), from my MemoChat colours.
 */
import type { SceneDef } from "./sceneTypes";
import type { SceneId } from "./messageScene";

const NE = 8;
const LIST: SceneDef[] = [];
const scene3d = (def: SceneDef) => void LIST.push(def);

// Événements : uE[i] = (x, y, z, âge), uEK[i] = (genre, côté 0 moi / 1 elle, x2, y2).
function events() {
    const E = new Float32Array(NE * 4), K = new Float32Array(NE * 4), A = new Float32Array(NE); let next = 0;
    for (let i = 0; i < NE; i++) E[i * 4 + 3] = 99;
    return { E, K, A,
        push(x, y, z, kind, side, x2, y2, amp) { const o = next * 4; E[o] = x; E[o + 1] = y; E[o + 2] = z; E[o + 3] = 0; K[o] = kind; K[o + 1] = side; K[o + 2] = x2 || 0; K[o + 3] = y2 || 0; A[next] = amp === undefined ? 1 : Math.max(0, Math.min(1, amp)); next = (next + 1) % NE; },
        step(dt) { for (let i = 0; i < NE; i++) E[i * 4 + 3] += dt; } };
}
// Repos : on s'assoupit doucement après un silence, on se réveille vite.
function quiet(sc, S, dt) {
    sc.since += dt;
    const want = sc.sleep ? 1 : sc.since > 14 ? Math.min(1, (sc.since - 14) / 6) : 0;
    sc.idle += (want - sc.idle) * (1 - Math.exp(-dt * (want > sc.idle ? 0.6 : 3)));
    sc.ty[2] += ((sc.typing ? 1 : 0) - sc.ty[2]) * (1 - Math.exp(-dt * (sc.typing ? 4 : 2)));
}
// A point of the screen (CSS px) → the world, in the plane z (the camera looks down -z from CAMZ).
function finger(sc, S, x, y, z) { const f = Math.tan(sc.fov / 2), dist = sc.CAMZ - z; return [(x / S.W * 2 - 1) * f * S.W / S.H * dist, (1 - y / S.H * 2) * f * dist]; }
const SIDE = (s) => (s === 'her' ? 1 : 0);

/* ══ 1. Abysse — plancton bioluminescent qui s'allume quand on le dérange ══ */
scene3d({
    id: 'abysse', name: 'Abysse', seed: 5,
    thumb(g, s, p) {
        for (let i = 0; i < 160; i++) { const x = (i * 97.13 % 1) * s, y = (i * 61.7 % 1) * s, d = Math.abs(x - s * (.35 + y / s * .3)); const lit = Math.exp(-d * d / 60); g.fillStyle = p.css(lit > .2 ? p.hi : p.b, .25 + lit * .75); g.beginPath(); g.arc(x, y, .7 + lit * 1.6, 0, 6.283); g.fill(); }
        const gr = g.createRadialGradient(s * .5, s * .55, 0, s * .5, s * .55, s * .25); gr.addColorStop(0, p.css(p.a, .45)); gr.addColorStop(1, p.css(p.a, 0)); g.fillStyle = gr; g.fillRect(0, 0, s, s);
    },
    create(S) {
        const { gl, K, G, rnd } = S, ev = events();
        const sc = {
            fog: new Float32Array([6.5, .085, .1]),
            bg: S.bgParams({ glow: new Float32Array([.1, 1.1, 1.1, .14]), glowRole: 'b', fx: new Float32Array([.09, 0, 0, 0]), grad: new Float32Array([-1, 1.2]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, ty: new Float32Array([0, 0, 0, 0]),
            build() {
                const n = 7000, d = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) d[i] = rnd();
                this.mesh = K.mesh([['aS', K.buffer(d), 4]], n);
                this.prog = K.program(G.COMMON + `
attribute vec4 aS; uniform vec4 uE[${NE}], uEK[${NE}], uTy; uniform float uIdle, uEA[${NE}];
void main(){
  float spd = 1. - uIdle * .65, span = 11.;
  float z0 = -4. + aS.z * 7.2, hw = .62 * (7. - z0);
  vec3 p = vec3((aS.x - .5) * 2. * hw, mod(aS.y * span + uT * (.03 + .05 * aS.w) * spd, span) - span * .5, z0);
  p.x += sin(uT * .11 * spd + aS.w * 40. + p.y * .35) * .35 + sin(p.y * 1.3 + uT * .23 * spd) * .05;
  p.z += cos(uT * .09 * spd + aS.w * 25.) * .25;
  float tw = .5 + .5 * sin(uT * (.6 + aS.w) + aS.w * 60.), lum = 0.; vec3 hot = vec3(0.);
  for (int i = 0; i < ${NE}; i++) {
vec4 E = uE[i], Q = uEK[i]; float age = E.w, amp = uEA[i]; if (age > 7.) continue;
vec3 c = Q.y < .5 ? uA : uB; float k = 0.;
if (Q.x < .5) {            // arrivée, réaction : une onde, un cœur de lumière
  vec3 q = (p - E.xyz) * vec3(1., 1., .5); float d = length(q);
  float ring = exp(-pow((d - age * 2.1) * 1.25, 2.)) * exp(-age * .6), core = exp(-d * d * 1.1) * exp(-age * 1.2);
  k = ring * 2.6 + core * 2.6; p += normalize(q + 1e-4) * ring * .24 * amp;
} else if (Q.x < 1.5) {    // sillage : quelque chose est monté de E.xy à Q.zw
  vec2 a = E.xy, b = Q.zw, ab = b - a; float L = length(ab), h = clamp(dot(p.xy - a, ab) / (L * L), 0., 1.);
  vec2 n = p.xy - (a + ab * h); float d = length(n) + abs(p.z - E.z) * .35;
  float behind = age * 3. - h * L, on = step(0., behind) * exp(-behind * .55);
  k = exp(-d * d * 3.) * on * 2.3 * exp(-age * .3);
  p.xy += vec2(-n.y, n.x) * exp(-d * d * 1.6) * on * .5 * amp;
} else {                   // comète : une lumière file de E.xy à Q.zw (lu, réponse)
  vec2 a = E.xy, b = Q.zw, ab = b - a; float u = clamp(age / .9, 0., 1.), us = u * u * (3. - 2. * u);
  float h = clamp(dot(p.xy - a, ab) / dot(ab, ab), 0., 1.), dl = length(p.xy - (a + ab * h)) + abs(p.z - E.z) * .4;
  float fade = exp(-max(0., age - .9) * 2.2);
  k = (exp(-dl * dl * 18.) * step(h, us) * exp(-(us - h) * 3.5) * 1.3 + exp(-pow(length(p.xy - mix(a, b, us)), 2.) * 7.) * 2.) * fade;
}
lum += k * amp; hot += c * k * amp;
  }
  float dty = length((p - vec3(uTy.xy, -.5)) * vec3(1., 1., .45)), ty = uTy.z * exp(-dty * dty * .8) * (.5 + .5 * sin(uT * 15.));
  lum += ty; hot += (uTy.w < .5 ? uA : uB) * ty;
  float lone = step(.9955, aS.w) * pow(max(0., sin(uT * .45 + aS.w * 997.)), 60.) * 3.;
  lum += lone; hot += uHi * lone;
  float base = (.17 + .3 * tw * tw) * (1. - uIdle * .5);
  vec3 col = (mix(mix(uB, uA, aS.x), uHi, .25 * tw) * base + hot) / max(1e-3, base + lum);
  col = mix(col, uHi, clamp(lum * .25, 0., .6));
  emit(p, 1.55 + tw * .9 + min(lum, 3.) * 1.6, col, base + min(lum, 2.5) * 1.); }`, G.FRAG_PT);
                // Bokeh : quelques grosses particules floues tout près de l'œil.
                const nb = 70, db = new Float32Array(nb * 4); for (let i = 0; i < nb * 4; i++) db[i] = rnd();
                this.bok = K.mesh([['aB', K.buffer(db), 4]], nb);
                this.bprog = K.program(G.COMMON + `
attribute vec4 aB; uniform float uIdle;
void main(){ vec3 p = vec3((aB.x - .5) * 5., mod(aB.y * 9. + uT * .05, 9.) - 4.5, 3. + aB.z * 2.5); p.x += sin(uT * .1 + aB.w * 9.) * .3;
  emit(p, 7. + aB.w * 6., mix(uA, uB, aB.w), .035 * (1. - uIdle * .5)); }`, G.FRAG_PT);
            },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false;
                const f = (x, y) => finger(this, S, x, y, -.5), k = d.k;
                if (type === 'typing') { this.typing = !!d.on; if (Number.isFinite(d.x) && Number.isFinite(d.y)) { const p = f(d.x, d.y); this.ty[0] = p[0]; this.ty[1] = p[1]; } this.ty[3] = SIDE(d.side); }
                else if (type === 'msg') { const a = f(d.x, d.y + 160), b = f(d.x, d.y); ev.push(a[0], a[1], -.5, 1, SIDE(d.side), b[0], b[1], k); ev.push(b[0], b[1], -.5, 0, SIDE(d.side), 0, 0, k); }
                else if (type === 'react') { const p = f(d.x, d.y); ev.push(p[0], p[1], -.5, 0, SIDE(d.side), 0, 0, k); }
                else if (type === 'seen' || type === 'reply') { const a = f(d.x, d.y), b = f(d.x2, d.y2); ev.push(a[0], a[1], -.5, 2, SIDE(d.side), b[0], b[1], k); }
                else if (type === 'sleep') this.sleep = true;
            },
            update() { const t = S.t; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .05) * .25, Math.sin(t * .04) * .15, this.CAMZ, 0, 0, 0); ev.step(S.dt); quiet(this, S, S.dt); },
            draw() {
                S.ink = 0; S.blendPoints();
                let u = S.common(this.prog, this.fog); gl.uniform4fv(u.uE, ev.E); gl.uniform4fv(u.uEK, ev.K); gl.uniform1fv(u.uEA, ev.A); gl.uniform4fv(u.uTy, this.ty); gl.uniform1f(u.uIdle, this.idle); K.draw(this.prog, this.mesh, 0, S.count(this.mesh.n));
                u = S.common(this.bprog, this.fog); gl.uniform1f(u.uIdle, this.idle); K.draw(this.bprog, this.bok);
            },
        };
        return sc;
    },
});

/* ══ 2. Fils — un rideau de filaments de lumière, des perles qui glissent ══ */
const NF = 30, PER = 150;
scene3d({
    id: 'fils', name: 'Fils', seed: 7,
    thumb(g, s, p) {
        for (let k = 0; k < 11; k++) { const x0 = (k + .5) / 11 * s; g.beginPath(); g.moveTo(x0, 0); for (let j = 1; j <= 20; j++) g.lineTo(x0 + Math.sin(j * .5 + k) * j * .35, j / 20 * s * (.55 + (k * .37 % 1) * .4)); g.strokeStyle = p.css(k % 2 ? p.a : p.b, .55); g.lineWidth = .9; g.stroke();
            const by = ((k * .29) % 1) * s * .6 + 8; g.fillStyle = p.css(p.hi, .95); g.beginPath(); g.arc(x0 + Math.sin(by / s * 10 + k) * 2, by, 1.6, 0, 6.283); g.fill(); }
    },
    create(S) {
        const { gl, K, G, rnd } = S, ev = events();
        const sc = {
            fog: new Float32Array([6.5, .1, .14]),
            bg: S.bgParams({ glow: new Float32Array([0, 1.2, 1.2, .16]), glowRole: 'a', fx: new Float32Array([.07, 0, 0, 0]), grad: new Float32Array([-1, 1.2]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, ty: new Float32Array([0, 0, 0, 0]),
            build() {
                const D = []; for (let k = 0; k < NF; k++) for (let i = 0; i < PER; i++) D.push(k, i / (PER - 1), rnd(), rnd());
                for (let i = 0; i < 1400; i++) D.push(-1, rnd(), rnd(), rnd());   // poussière en suspension
                const data = new Float32Array(D);
                this.mesh = K.mesh([['aF', K.buffer(data), 4]], data.length / 4);
                this.prog = K.program(G.COMMON + `
attribute vec4 aF; uniform vec4 uE[${NE}], uEK[${NE}], uTy; uniform float uIdle, uHalfW, uTop, uEA[${NE}];
void main(){
  float spd = 1. - uIdle * .65;
  if (aF.x < 0.) {   // poussière
vec3 q = vec3((aF.y - .5) * 10., mod(aF.z * 14. - uT * .05 * spd, 14.) - 7., -6. + aF.w * 8.);
emit(q, .7, mix(uA, uB, aF.w), .2 * (1. - uIdle * .4)); return; }
  float k = aF.x, u = aF.y, z = -2.8 + fract(k * .618) * 3.4, persp = (7. - z) / 7.;
  float fx = ((k + .5) / ${NF}. * 2. - 1.) * uHalfW * .98, len = 3.6 + 4.4 * fract(k * .371), s = u * len, top = uTop * 1.02;
  vec2 sp = vec2(fx, top - s);   // position « écran » (plan z = 0)
  sp.x += sin(u * 4.5 - uT * .8 * spd + k * 1.3) * .24 * u + sin(uT * .31 * spd + k) * .07 * u;
  float dz = cos(u * 3.1 - uT * .6 * spd + k * 2.1) * .18 * u;
  float bead = pow(fract(u * 3. - uT * .28 * spd + k * .37), 18.), lum = 0.; vec3 hot = vec3(0.);
  for (int i = 0; i < ${NE}; i++) {
vec4 E = uE[i], Q = uEK[i]; float age = E.w, amp = uEA[i]; if (age > 7.) continue;
vec3 c = Q.y < .5 ? uA : uB; float kk = 0., dx = sp.x - E.x, side = exp(-dx * dx * .3);
if (Q.x < .5) {            // message : une pulsation descend les fils de son côté, ils ondulent
  float pulse = exp(-pow((s - age * 4.5) * 1.3, 2.)) * exp(-age * .4);
  kk = pulse * side * 2.; sp.x += sin(s * 3. - age * 9.) * pulse * side * .22 * amp;
} else if (Q.x < 1.5) {    // réaction : les fils se penchent vers elle et nouent un point de lumière
  vec2 q = E.xy - sp; float d = length(q), env = smoothstep(0., .4, age) * (1. - smoothstep(1.4, 3., age)), pull = exp(-d * d * .45) * env;
  sp += q * pull * .6 * amp; kk = pull * 1.4 + exp(-d * d * 5.) * env * 1.6;
} else {                   // lu, réponse : une perle claire descend jusqu'au point
  float pick = exp(-dx * dx * 5.), head = clamp(age / 1.1, 0., 1.) * (top - E.y);
  kk = pick * (exp(-pow((s - head) * 3.2, 2.)) * 2.6 + step(s, head) * exp(-(head - s) * 1.5) * .5) * exp(-max(0., age - 1.1) * 1.8);
}
lum += kk * amp; hot += c * kk * amp;
  }
  float tside = exp(-pow(sp.x - uTy.x, 2.) * .35) * uTy.z;
  sp.x += sin(uT * 21. + s * 6.) * .03 * tside * u; lum += tside * .4 * (.55 + .45 * sin(uT * 15.)); hot += (uTy.w < .5 ? uA : uB) * tside * .4;
  vec3 p = vec3(sp * persp, z + dz);
  vec3 col = mix(uA, uB, fract(k * .41 + .12));
  float fade = (1. - u * .7) * smoothstep(0., .04, u), base = (.34 + bead * 1.1) * fade * (1. - uIdle * .45);
  vec3 C = (mix(col, uHi, bead * .6) * base + hot * fade) / max(1e-3, base + lum * fade);
  emit(p, .8 + bead * 1.9 + min(lum, 3.) * 1.25, C, base + min(lum, 2.5) * .85 * fade); }`, G.FRAG_PT);
                // La tringle : un liseré de lumière en haut, d'où pendent les fils.
                const nr = 260, dr = new Float32Array(nr * 2); for (let i = 0; i < nr; i++) { dr[i * 2] = i / (nr - 1); dr[i * 2 + 1] = rnd(); }
                this.rail = K.mesh([['aR', K.buffer(dr), 2]], nr);
                this.rprog = K.program(G.COMMON + `
attribute vec2 aR; uniform float uHalfW, uTop, uIdle;
void main(){ vec3 p = vec3((aR.x * 2. - 1.) * uHalfW, uTop * 1.02 + .02, 0.); float w = .5 + .5 * sin(aR.x * 40. - uT * 1.5);
  emit(p, .9 + w * .8, mix(uA, uHi, w * .5), (.35 + .4 * w) * (1. - uIdle * .4)); }`, G.FRAG_PT);
            },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false;
                const f = (x, y) => finger(this, S, x, y, 0), k = d.k;
                if (type === 'typing') { this.typing = !!d.on; if (Number.isFinite(d.x) && Number.isFinite(d.y)) { const p = f(d.x, d.y); this.ty[0] = p[0]; this.ty[1] = p[1]; } this.ty[3] = SIDE(d.side); }
                else if (type === 'msg') { const p = f(d.x, d.y); ev.push(p[0], p[1], 0, 0, SIDE(d.side), 0, 0, k); }
                else if (type === 'react') { const p = f(d.x, d.y); ev.push(p[0], p[1], 0, 1, SIDE(d.side), 0, 0, k); }
                else if (type === 'seen' || type === 'reply') { const p = f(d.x2, d.y2); ev.push(p[0], p[1], 0, 2, SIDE(d.side), 0, 0, k); }
                else if (type === 'sleep') this.sleep = true;
            },
            update() { const t = S.t; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .05) * .15, Math.sin(t * .04) * .1, this.CAMZ, 0, 0, 0); ev.step(S.dt); quiet(this, S, S.dt); },
            draw() {
                S.ink = 0; S.blendPoints(); const f = Math.tan(this.fov / 2), hh = f * this.CAMZ, hw = hh * S.W / S.H;
                let u = S.common(this.prog, this.fog); gl.uniform4fv(u.uE, ev.E); gl.uniform4fv(u.uEK, ev.K); gl.uniform1fv(u.uEA, ev.A); gl.uniform4fv(u.uTy, this.ty); gl.uniform1f(u.uIdle, this.idle); gl.uniform1f(u.uHalfW, hw); gl.uniform1f(u.uTop, hh);
                K.draw(this.prog, this.mesh);
                u = S.common(this.rprog, this.fog); gl.uniform1f(u.uHalfW, hw); gl.uniform1f(u.uTop, hh); gl.uniform1f(u.uIdle, this.idle); K.draw(this.rprog, this.rail);
            },
        };
        return sc;
    },
});

/* ══ 3. Duo — deux astres de particules, reliés par un fil ══ */
const SH = 2400, CO = 360, TL = 6 * 70, BU = 420, LK = 260;
scene3d({
    id: 'duo', name: 'Duo', seed: 11,
    thumb(g, s, p) {
        const A = [s * .32, s * .42], B = [s * .7, s * .55];
        g.strokeStyle = p.css(p.hi, .6); g.lineWidth = 1; g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(s * .5, s * .62, B[0], B[1]); g.stroke();
        for (const [c, col, r] of [[A, p.a, s * .12], [B, p.b, s * .1]]) { const gr = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], r * 1.8); gr.addColorStop(0, p.css(col, .9)); gr.addColorStop(.4, p.css(col, .35)); gr.addColorStop(1, p.css(col, 0)); g.fillStyle = gr; g.beginPath(); g.arc(c[0], c[1], r * 1.8, 0, 6.283); g.fill(); g.strokeStyle = p.css(col, .8); g.beginPath(); g.arc(c[0], c[1], r, 0, 6.283); g.stroke(); }
    },
    create(S) {
        const { gl, K, G, rnd } = S;
        const sc = {
            fog: new Float32Array([6.5, .1, .14]),
            bg: S.bgParams({ glow: new Float32Array([0, .45, 1.1, .12]), glowRole: 'mid', fx: new Float32Array([0, 0, -.2, .9]), grad: new Float32Array([-1, 1.1]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, tyside: 0, ty: new Float32Array(4),
            uO: new Float32Array(8), uOV: new Float32Array(8), uOL: new Float32Array(8), uLink: new Float32Array([0, 99, 0, 0]),
            flare: [0, 0], burst: [99, 99], comet: { dir: 0, age: 99, side: 0 }, twist: 0, twAge: 99, ang: 0,
            build() {
                const D = [];
                for (let o = 0; o < 2; o++) {
                    for (let i = 0; i < SH; i++) D.push(o, 0, i / SH, rnd());                          // coquille (Fibonacci)
                    for (let i = 0; i < CO; i++) D.push(o, 1, rnd(), rnd());                           // cœur
                    for (let i = 0; i < TL; i++) D.push(o, 2, (i % 70) / 69, Math.floor(i / 70) + rnd() * .3); // traînes
                    for (let i = 0; i < BU; i++) D.push(o, 3, i / BU, rnd());                          // éclats
                }
                for (let i = 0; i < LK; i++) D.push(2, 4, i / (LK - 1), rnd());                        // le fil
                for (let i = 0; i < 1600; i++) D.push(3, 5, rnd(), rnd());                             // poussière d'étoiles
                const data = new Float32Array(D);
                this.mesh = K.mesh([['aD', K.buffer(data), 4]], data.length / 4);
                this.prog = K.program(G.COMMON + `
attribute vec4 aD; uniform vec4 uO[2], uOV[2], uOL[2], uLink; uniform float uIdle;
vec3 fib(float t){ float y = 1. - 2. * t, r = sqrt(max(0., 1. - y * y)), th = t * 2399.963; return vec3(cos(th) * r, y, sin(th) * r); }
void main(){
  float o = aD.x, kind = aD.y, u = aD.z, r = aD.w;
  if (kind > 4.5) { vec3 q = vec3((u - .5) * 12., (r - .5) * 14., -7. + fract(u * 13.7 + r * 7.1) * 6.);
float tw = .5 + .5 * sin(uT * (.4 + r) + u * 90.); emit(q, .5 + tw * .3, mix(uA, uB, r), (.06 + .1 * tw) * (1. - uIdle * .4)); return; }
  if (kind > 3.5) {   // le fil : une chaînette qui ondule, une comète qui file
vec3 A = uO[0].xyz, B = uO[1].xyz, d = B - A; vec3 n1 = normalize(cross(d, vec3(0., 0., 1.))), n2 = normalize(cross(d, n1));
float sag = .35 + .25 * uIdle, tw = uLink.z;
vec3 p = mix(A, B, u) - vec3(0., sag * 4. * u * (1. - u), 0.);
p += (n1 * sin(u * 9. - uT * 1.2) + n2 * cos(u * 7. - uT * .9)) * .04 * sin(u * 3.1416);
p += (n1 * cos(u * 22. + uT * 4.) + n2 * sin(u * 22. + uT * 4.)) * tw * .16 * sin(u * 3.1416);
float hu = uLink.x > 0. ? uLink.y / 1.1 : 1. - uLink.y / 1.1, alive = step(uLink.y, 1.25) * step(.5, abs(uLink.x));
float head = exp(-pow((u - hu) * 18., 2.)) * alive * uLink.w, trail = (uLink.x > 0. ? step(u, hu) * exp(-(hu - u) * 6.) : step(hu, u) * exp(-(u - hu) * 6.)) * alive * uLink.w;
vec3 cc = uLink.x > 0. ? uA : uB;
float sp = pow(fract(u * 5. - uT * .35), 14.) * .6;
vec3 col = mix(mix(uA, uB, u), uHi, sp + head);
emit(p, .75 + sp * 1.2 + head * 3.5 + trail * 1.2, mix(col, cc, trail * .5), .3 + sp * .5 + head * 1.4 + trail * .7); return; }
  int oi = int(o + .5); vec4 O = oi == 0 ? uO[0] : uO[1], V = oi == 0 ? uOV[0] : uOV[1], Lm = oi == 0 ? uOL[0] : uOL[1];
  vec3 hue = oi == 0 ? uA : uB;
  float br = 1. + .055 * sin(uT * V.w + o * 3.1) + Lm.y * .07 * sin(uT * 9.) + Lm.z * .25;
  vec3 p; float sz = 1., a = .5; vec3 col = hue;
  if (kind < .5) {          // coquille fine, festonnée, qui respire
vec3 dir = fib(u); float wob = .025 * sin(dir.y * 9. + uT * 1.3 + o) + .02 * sin(dir.x * 13. - uT * .9);
p = O.xyz + dir * O.w * (br + wob);
float rim = pow(1. - abs(dir.z), 2.); sz = .9 + rim * .6; a = .28 + .42 * rim + Lm.x * .45; col = mix(hue, uHi, .15 + .4 * rim + Lm.z * .5);
  } else if (kind < 1.5) {  // le cœur : quelques grosses lueurs douces
vec3 dir = fib(u); float rr = pow(fract(r * 7.31), .7) * O.w * .42; p = O.xyz + dir * rr * (1. + .06 * sin(uT * 2. + u * 40.));
float soft = step(.82, r); sz = mix(2.6, 10., soft); a = mix(.25, .06, soft) * (1. + Lm.x * 1.5 + Lm.z * 2.); col = mix(uHi, hue, mix(.35, .65, soft));
  } else if (kind < 2.5) {  // traînes : elles suivent le mouvement, comme des tentacules
float k = floor(r), s = u, th = k / 6. * 6.2832 + .4;
vec3 back = -normalize(V.xyz + vec3(1e-4, -.02, 0.));
vec3 side = normalize(cross(back, vec3(0., 1., 0.)) + 1e-4), up = cross(side, back);
vec3 root = O.xyz + (side * cos(th) + up * sin(th)) * O.w * .75;
p = root + back * s * (1.1 + .4 * fract(k * .618)) + (side * sin(s * 7. - uT * 2. + k) + up * cos(s * 6. - uT * 1.6 + k * 2.)) * .07 * s;
float bead = pow(fract(s * 3. - uT * .5 + k * .37), 16.); sz = .8 + bead * 2.; a = (.5 + bead * .7) * (1. - s * .8); col = mix(hue, uHi, bead * .7);
  } else {                  // éclats : un anneau qui s'échappe quand on réagit
float age = Lm.w; vec3 dir = fib(u); float R = O.w * (1. + age * 2.6);
p = O.xyz + dir * R; float live = step(age, 1.6) * exp(-age * 1.8);
sz = 1.2 + live * 1.5; a = live * (.6 + .4 * r); col = mix(hue, uHi, .5);
  }
  emit(p, sz, col, a * (1. - uIdle * .35)); }`, G.FRAG_PT);
            },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false; const sd = SIDE(d.side), k = d.k === undefined ? 1 : Math.max(0, Math.min(1, d.k));
                if (type === 'typing') { this.typing = !!d.on; this.tyside = sd; }
                else if (type === 'msg') { this.comet = { dir: sd ? -1 : 1, age: 0, k }; this.flare[sd] = Math.max(this.flare[sd], k); setTimeout(() => { this.flare[1 - sd] = Math.max(this.flare[1 - sd], k); }, 1050); }
                else if (type === 'react') { if (k > .5) this.burst[sd] = 0; this.flare[sd] = Math.max(this.flare[sd], .8 * k); }
                else if (type === 'reply') { this.twAge = 0; }
                else if (type === 'seen') { this.flare[sd] = .6; }
                else if (type === 'sleep') this.sleep = true;
            },
            update() {
                const t = S.t, dt = S.dt; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .06) * .3, .3 + Math.sin(t * .05) * .1, this.CAMZ, 0, .3, 0);
                quiet(this, S, dt);
                this.ang += dt * (.22 - this.idle * .08);
                const R = 1.25 - this.idle * .55, cy = 2.35, a = this.ang;
                const pos = [[Math.cos(a) * R, cy + Math.sin(a * 1.3) * .18, Math.sin(a) * R * .55], [-Math.cos(a) * R, cy - Math.sin(a * 1.3) * .18, -Math.sin(a) * R * .55]];
                for (let o = 0; o < 2; o++) {
                    const k = o * 4, px = this.uO[k], py = this.uO[k + 1], pz = this.uO[k + 2];
                    this.uO[k] = pos[o][0]; this.uO[k + 1] = pos[o][1]; this.uO[k + 2] = pos[o][2]; this.uO[k + 3] = .58;
                    if (dt > 0) { this.uOV[k] = (pos[o][0] - px) / dt * .3 + this.uOV[k] * .7; this.uOV[k + 1] = (pos[o][1] - py) / dt * .3 + this.uOV[k + 1] * .7; this.uOV[k + 2] = (pos[o][2] - pz) / dt * .3 + this.uOV[k + 2] * .7; }
                    const typingMe = this.typing && this.tyside === o ? 1 : 0;
                    this.uOV[k + 3] = (1.6 + typingMe * 3) * (1 - this.idle * .45);
                    this.flare[o] *= Math.exp(-dt * 1.8); this.burst[o] += dt;
                    this.uOL[k] = typingMe * .6 + this.flare[o] * .6; this.uOL[k + 1] = this.ty[2] * typingMe; this.uOL[k + 2] = this.flare[o]; this.uOL[k + 3] = this.burst[o];
                }
                this.comet.age += dt; this.twAge += dt;
                this.uLink[0] = this.comet.dir || 0; this.uLink[1] = this.comet.age; this.uLink[3] = this.comet.k === undefined ? 1 : this.comet.k; this.uLink[2] = Math.sin(Math.min(1, this.twAge / 2.4) * Math.PI) * (this.twAge < 2.4 ? 1 : 0);
            },
            draw() {
                S.ink = 0; S.blendPoints();
                const u = S.common(this.prog, this.fog); gl.uniform4fv(u.uO, this.uO); gl.uniform4fv(u.uOV, this.uOV); gl.uniform4fv(u.uOL, this.uOL); gl.uniform4fv(u.uLink, this.uLink); gl.uniform1f(u.uIdle, this.idle);
                K.draw(this.prog, this.mesh);
            },
        };
        return sc;
    },
});

/* ══ 4. Constellation — chaque message pose une étoile ; la conversation dessine votre ciel ══ */
const CS = 24, CL = 22;
/*
 * Une figure du vrai ciel (le Bélier…) : ses étoiles en ascension droite et déclinaison (degrés,
 * J2000) avec leur magnitude, et ses traits. Projetée nord en haut, est à gauche, dans le haut de
 * la scène (plan z = -1). Un autre signe n'est qu'une liste de plus.
 */
function skyFigure(stars, lines) {
    const ra0 = stars.reduce((a, f) => a + f.ra, 0) / stars.length, dec0 = stars.reduce((a, f) => a + f.dec, 0) / stars.length;
    const kx = .2 * Math.cos(dec0 * Math.PI / 180), ky = .2;
    return { lines, stars: stars.map((f) => ({ x: -(f.ra - ra0) * kx, y: (f.dec - dec0) * ky + 2.2, mag: f.mag })) };
}
// Hamal (α), Sheratan (β), Mesarthim (γ), 41 Ari, puis des étoiles sans trait ; tracé classique γ–β–α–41 Ari.
const ARIES = skyFigure([
    { ra: 31.793, dec: 23.462, mag: 2.0 }, { ra: 28.660, dec: 20.808, mag: 2.64 }, { ra: 28.383, dec: 19.294, mag: 3.86 },
    { ra: 42.700, dec: 27.260, mag: 3.63 }, { ra: 47.907, dec: 19.727, mag: 4.35 }, { ra: 44.803, dec: 21.340, mag: 4.63 },
    { ra: 41.977, dec: 29.247, mag: 4.51 }, { ra: 40.863, dec: 27.707, mag: 4.65 },
], [[2, 1], [1, 0], [0, 3]]);

// Les vignettes : une poussière d'étoiles, puis des étoiles reliées (x, y de 0 à 1 ; r : leur taille, a : leur éclat).
function thumbSky(g, s, p, pts, lines) {
    for (let i = 0; i < 70; i++) { g.fillStyle = p.css(p.hi, .25 + (i % 3) * .12); g.fillRect((i * .618 % 1) * s, (i * .377 % 1) * s, 1, 1); }
    g.lineWidth = .9; g.strokeStyle = p.css(p.hi, .5); g.beginPath(); lines.forEach(([a, b]) => { g.moveTo(pts[a][0] * s, pts[a][1] * s); g.lineTo(pts[b][0] * s, pts[b][1] * s); }); g.stroke();
    pts.forEach(([x, y, r = .075, a = 1], i) => { const c = i % 2 ? p.b : p.a; r *= s; const gr = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, r); gr.addColorStop(0, p.css(p.hi, a)); gr.addColorStop(.22, p.css(c, .85 * a)); gr.addColorStop(1, p.css(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(x * s, y * s, r, 0, 6.283); g.fill(); });
}
// Une figure choisie (sky.ts : x, y de 0 à 1, éclat b) → la scène, comme le Bélier ci-dessus (b → magnitude).
function figureInScene(f) {
    return { lines: f.lines, stars: f.stars.map((s) => ({ x: (s.x - .5) * 3, y: 2.1 - (s.y - .5) * 3, mag: (1.25 - s.b) / .2 })) };
}
/** La vignette d'une figure choisie (Options › Scène vivante). */
export function skyThumb(f) {
    const pts = f.stars.map((s) => [.12 + s.x * .76, .12 + s.y * .76, .03 + Math.max(0, s.b - .35) * .07, Math.max(.45, Math.min(1, s.b))]);
    return (g, size, p) => thumbSky(g, size, p, pts, f.lines);
}
const CONSTELLATION_THUMB = [[.16, .28], [.36, .16], [.55, .34], [.4, .54], [.68, .5], [.82, .72], [.58, .84]];
const ARIES_THUMB = ARIES.stars.map((f) => [.5 + f.x / 4.2, .5 - (f.y - 2.2) / 4.2, .035 + Math.max(0, 3.2 - f.mag) * .03 + (f.mag < 4 ? .02 : 0), Math.max(.45, Math.min(1, 1 - (f.mag - 2) * .22))]);

/*
 * figure : null, le ciel d'avant (quelques étoiles déjà reliées) ; sinon une figure du ciel, qui
 * s'allume de la plus brillante à la plus faible puis se trace trait par trait (en 5 s) et reste,
 * fixe : la conversation ne la fait pas monter, et les étoiles des messages ne la remplacent pas.
 * Ses heures sont celles de la scène (S.t) : l'image fixe (« moins d'animations », t = 7) la
 * montre entière.
 */
function constellation(id, name, figure, thumb) { return {
    id, name, seed: 13, thumb,
    create(S) {
        const { gl, K, G, rnd } = S;
        const fig = figure && S.sky.fig ? figureInScene(S.sky.fig) : figure, bright = S.sky.k; // la figure choisie (le Bélier sinon), son intensité
        const sc = {
            fog: new Float32Array([7, .08, .12]),
            bg: S.bgParams({ glow: new Float32Array([0, .7, 1.1, .11]), glowRole: 'b', fx: new Float32Array([0, 0, -1, .7]), grad: new Float32Array([-1, 1.15]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, ty: new Float32Array(4),
            stars: [], lines: [], off: 0, offT: 0, seen: new Float32Array([99, 1, 0, 0]), bu: new Float32Array([0, 0, 99, 0]), buK: 1,
            uS: new Float32Array(CS * 4), uSA: new Float32Array(CS * 4), uLn: new Float32Array(CL * 4), uLm: new Float32Array(CL * 4),
            build() {
                const D = [];
                for (let i = 0; i < 1500; i++) D.push(0, rnd(), rnd(), rnd());                       // poussière d'étoiles
                for (let i = 0; i < 260; i++) D.push(1, rnd(), rnd(), rnd());                        // voile de nébuleuse
                for (let s = 0; s < CS; s++) { D.push(2, s, 0, 0); D.push(2, s, 1, 0); for (let j = 0; j < 24; j++) D.push(2, s, 2, j); }  // étoiles : cœur, halo, 4 aigrettes
                for (let l = 0; l < CL; l++) for (let i = 0; i < 80; i++) D.push(3, l, i / 79, rnd());  // les traits
                for (let i = 0; i < 110; i++) D.push(4, rnd(), rnd(), rnd());                         // l'étoile qui se forme (on écrit)
                for (let i = 0; i < 48; i++) D.push(5, i / 48, rnd(), rnd());                        // l'éclat d'une réaction
                const data = new Float32Array(D);
                this.mesh = K.mesh([['aD', K.buffer(data), 4]], data.length / 4);
                this.prog = K.program(G.COMMON + `
attribute vec4 aD; uniform vec4 uS[${CS}], uSA[${CS}], uLn[${CL}], uLm[${CL}], uTy, uSeen, uBu; uniform float uIdle, uTop, uHalfW, uBuK, uK;
vec3 side(float s){ return s < .5 ? uA : uB; }
void main(){
  float kind = aD.x, spd = 1. - uIdle * .6, dim = 1. - uIdle * .45;
  if (kind < .5) {          // poussière d'étoiles, lointaine
vec3 p = vec3((aD.y - .5) * 13., (aD.z - .5) * 18., -9. + aD.w * 5.);
float tw = .5 + .5 * sin(uT * (.5 + aD.w * 1.5) * spd + aD.y * 80.);
emit(p, .5 + tw * .4, mix(uHi, mix(uA, uB, aD.w), .5), (.07 + .2 * tw * tw) * dim); return; }
  if (kind < 1.5) {         // un voile de nébuleuse en diagonale, très doux
float u = aD.y; vec3 p = vec3((u - .5) * 9., (u - .5) * -7. + (aD.z - .5) * 2.6, -7. + aD.w * 2.);
p.x += sin(uT * .05 + aD.z * 9.) * .3;
emit(p, 12. + aD.w * 10., mix(uA, uB, u), .018 * dim); return; }
  if (kind < 2.5) {         // une étoile
int si = int(aD.y + .5); vec4 X = uS[si], A = uSA[si];
if (X.w < .005) { emit(vec3(0., 0., -50.), 0., uHi, 0.); return; }
float age = A.y, born = smoothstep(0., .6, age), pop = 1. + 1.1 * exp(-age * 2.2) * smoothstep(0., .25, age) * A.w;
float tw = .78 + .22 * sin(uT * (1.3 + fract(float(si) * .37)) * spd + float(si) * 2.1);
float fl = A.z, top = 1. - smoothstep(uTop - 1.2, uTop + .2, X.y);
vec3 c = side(A.x), p = X.xyz; float life = X.w * top * born * dim;
if (aD.z < .5) { emit(p, (3.4 + fl * 2.) * pop * tw, mix(c, uHi, .65), (1. + fl * .4) * life); return; }
if (aD.z < 1.5) { emit(p, (17. + fl * 10.) * pop, c, (.1 + fl * .14) * life); return; }
float arm = floor(aD.w / 6.), j = mod(aD.w, 6.), an = arm * 1.5708 + .785 + uT * .04;
vec2 dir = vec2(cos(an), sin(an)); float len = (j + 1.) * (.065 + fl * .035) * pop;
emit(p + vec3(dir * len, 0.), (1.1 - j * .12) * (1. + fl * .6), mix(c, uHi, .5), (.62 - j * .09) * tw * life); return; }
  if (kind < 3.5) {         // un trait entre deux messages qui se suivent (ou une réponse, en arc)
int li = int(aD.y + .5); vec4 L = uLn[li], M = uLm[li];
if (M.x > 900.) { emit(vec3(0., 0., -50.), 0., uHi, 0.); return; }
float u = aD.z, rep = step(1.5, M.z); vec2 a = L.xy, b = L.zw, d = b - a, n = normalize(vec2(-d.y, d.x) + 1e-5);
vec2 q = mix(a, b, u) + n * rep * sin(u * 3.1416) * length(d) * .32;
float grow = smoothstep(0., 1., M.x / .9), seen = 1. - u;
float on = step(u, grow + 1e-3), head = exp(-pow((u - grow) * 12., 2.)) * (1. - smoothstep(.85, 1.2, M.x));
float sp = clamp((uSeen.x - M.w * .34) / .5, 0., 1.), pulse = exp(-pow((seen - sp) * 13., 2.)) * step(.001, sp) * step(sp, .999) * uSeen.y;
float top = 1. - smoothstep(uTop - 1.2, uTop + .2, q.y), shimmer = .75 + .25 * sin(u * 46. - uT * 1.4 * spd + aD.w * 6.);
vec3 c = mix(side(M.y), side(mod(M.z, 2.)), u);
emit(vec3(q, -1.), .95 + head * 2.4 + pulse * 2.6, mix(c, uHi, .15 + head * .55 + pulse * .55), ((.46 + rep * .14) * shimmer * on + head * .8 + pulse * .9) * top * dim * uK); return; }
  if (kind < 4.5) {         // l'étoile qui se forme pendant qu'on écrit : la matière s'enroule et se resserre
float ph = fract(uT * .45 + aD.w), r = (.15 + aD.y * .7) * (1. - ph), an = aD.z * 6.2832 + uT * (1.2 + .4 / max(r, .08));
vec3 p = vec3(uTy.xy + vec2(cos(an), sin(an) * .7) * r, -1.);
float beat = .7 + .3 * sin(uT * 15.);
emit(p, 1. + ph * 1.6, mix(side(uTy.w), uHi, ph * .7), uTy.z * (.35 + ph * .65) * beat); return; }
  // l'éclat d'une réaction : un anneau d'étincelles autour de l'étoile
  float age = uBu.z, an = aD.y * 6.2832 + age * .6, r = .08 + (1. - exp(-age * 2.6)) * (.55 + aD.z * .25);
  vec3 p = vec3(uBu.xy + vec2(cos(an), sin(an)) * r, -1.);
  emit(p, .9 + aD.w * 1.1, mix(side(uBu.w), uHi, .55), exp(-age * 1.5) * step(age, 3.5) * uBuK * (.5 + .5 * aD.w)); }`, G.FRAG_PT);
                if (fig) {
                    const order = fig.stars.map((_, i) => i).sort((a, b) => fig.stars[a].mag - fig.stars[b].mag);
                    fig.stars.forEach((f, i) => this.stars.push({ x: f.x, y0: f.y, side: i % 2, age: 0, at: .3 + order.indexOf(i) * .25, fl: 0, base: Math.max(0, Math.min(.8, (3.2 - f.mag) * .35)), life: Math.max(.45, Math.min(1, 1 - (f.mag - 2) * .22)), w: 1, fixed: true }));
                    const per = Math.min(1, 6 / Math.max(1, fig.lines.length)); // (tracée en 6 s au plus, même longue)
                    fig.lines.forEach(([a, b], k) => this.addLine(a, b, 0, .3 + order.length * .25 + .4 + k * per));
                    return;
                }
                // Le ciel d'avant : quelques étoiles déjà reliées, en haut.
                const past = [[-1.2, 1.4], [-.35, 2.05], [.55, 1.55], [1.25, 2.4], [.2, 2.95], [-.9, 3.1]];
                past.forEach(([x, y], i) => { this.stars.push({ x, y0: y, side: i % 2, age: 9 + i, fl: 0, ph: rnd() * 6, life: 1, w: 0 }); if (i) this.addLine(i - 1, i, 0); });
            },
            // at : l'heure où il se trace (ceux d'une figure, qui restent).
            addLine(ia, ib, rep, at) {
                const A = this.stars[ia], B = this.stars[ib]; if (!A || !B) return;
                this.lines.push({ a: A, b: B, age: rep ? 0 : (B.age > 5 ? 9 : 0), rep, at, fixed: at !== undefined });
                while (this.lines.length > CL) this.lines.splice(this.lines.findIndex((l) => !l.fixed), 1);
            },
            y(s) { return s.y0 + (s.fixed ? 0 : this.off); }, // une étoile d'une figure ne monte pas avec la conversation
            nearest(x, y) { let best = -1, bd = 1e9; this.stars.forEach((s, i) => { const d = Math.hypot(s.x - x, this.y(s) - y); if (d < bd) { bd = d; best = i; } }); return best; },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false;
                const k = d.k === undefined ? 1 : Math.max(0, Math.min(1, d.k));
                const f = (x, y) => finger(this, S, x, y, -1);
                if (type === 'typing') { this.typing = !!d.on; if (Number.isFinite(d.x) && Number.isFinite(d.y)) { const p = f(d.x, d.y); this.ty[0] = p[0] * .7; this.ty[1] = p[1] + .35; } this.ty[3] = SIDE(d.side); }
                else if (type === 'msg') {
                    // la conversation monte d'un cran ; la nouvelle étoile se pose près de la bulle, vers le milieu
                    this.offT += .7;
                    const p = f(d.x, d.y), x = p[0] * .55 + (rnd() - .5) * .25, y = p[1] + .15;
                    this.stars.push({ x, y0: y - this.offT, side: SIDE(d.side), age: 0, fl: .4 * k, ph: rnd() * 6, life: 1, w: k });
                    while (this.stars.length > CS) { const o = this.stars.splice(this.stars.findIndex((s) => !s.fixed), 1)[0]; this.lines = this.lines.filter((l) => l.a !== o && l.b !== o); }
                    const n = this.stars.length; if (n > 1 && !this.stars[n - 2].fixed) this.addLine(n - 2, n - 1, 0);
                } else if (type === 'react') { const p = f(d.x, d.y), i = this.nearest(p[0] * .55, p[1]); if (i >= 0) { const s = this.stars[i]; s.fl = Math.max(s.fl, k); this.bu[0] = s.x; this.bu[1] = this.y(s); this.bu[2] = 0; this.bu[3] = SIDE(d.side); this.buK = k; } }
                else if (type === 'seen') { this.seen[0] = 0; this.seen[1] = k; const s = this.stars[this.stars.length - 1]; if (s) s.fl = Math.max(s.fl, .5 * k); }
                else if (type === 'reply') { const a = f(d.x, d.y), ia = this.nearest(a[0] * .55, a[1] + .15), ib = this.stars.length - 1; if (ia >= 0 && ia !== ib) this.addLine(ia, ib, 1); }
                else if (type === 'sleep') this.sleep = true;
            },
            update() {
                const t = S.t, dt = S.dt; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .05) * .3, Math.sin(t * .04) * .15, this.CAMZ, 0, 0, 0);
                quiet(this, S, dt);
                this.off += (this.offT - this.off) * (1 - Math.exp(-dt * 2.2));
                this.seen[0] += dt; this.bu[2] += dt;
                const top = Math.tan(this.fov / 2) * (this.CAMZ + 1);
                this.stars = this.stars.filter((s) => s.fixed || this.y(s) < top + 1.5);
                this.lines = this.lines.filter((l) => this.stars.includes(l.a) && this.stars.includes(l.b));
                this.uS.fill(0); this.uSA.fill(0);
                this.stars.forEach((s, i) => { s.age = s.at === undefined ? s.age + dt : t - s.at; s.fl = Math.max(s.base || 0, s.fl * Math.exp(-dt * .9)); const o = i * 4; this.uS[o] = s.x; this.uS[o + 1] = this.y(s); this.uS[o + 2] = -1; this.uS[o + 3] = s.life * bright; this.uSA[o] = s.side; this.uSA[o + 1] = s.age; this.uSA[o + 2] = s.fl; this.uSA[o + 3] = s.w; });
                for (let i = 0; i < CL; i++) this.uLm[i * 4] = 999;
                const n = this.lines.length;
                this.lines.forEach((l, i) => { l.age = l.at === undefined ? l.age + dt : t - l.at; const o = i * 4; this.uLn[o] = l.a.x; this.uLn[o + 1] = this.y(l.a); this.uLn[o + 2] = l.b.x; this.uLn[o + 3] = this.y(l.b); this.uLm[o] = l.age < 0 ? 999 : l.age; this.uLm[o + 1] = l.a.side; this.uLm[o + 2] = l.b.side + (l.rep ? 2 : 0); this.uLm[o + 3] = n - 1 - i; });
            },
            draw() {
                S.ink = 0; S.blendPoints(); const f = Math.tan(this.fov / 2), hh = f * (this.CAMZ + 1);
                const u = S.common(this.prog, this.fog);
                gl.uniform4fv(u.uS, this.uS); gl.uniform4fv(u.uSA, this.uSA); gl.uniform4fv(u.uLn, this.uLn); gl.uniform4fv(u.uLm, this.uLm);
                gl.uniform4fv(u.uTy, this.ty); gl.uniform4fv(u.uSeen, this.seen); gl.uniform4fv(u.uBu, this.bu); gl.uniform1f(u.uBuK, this.buK); gl.uniform1f(u.uK, bright);
                gl.uniform1f(u.uIdle, this.idle); gl.uniform1f(u.uTop, hh); if (u.uHalfW) gl.uniform1f(u.uHalfW, hh * S.W / S.H);
                K.draw(this.prog, this.mesh);
            },
        };
        return sc;
    },
}; }
scene3d(constellation('constellation', 'Constellation', null, (g, s, p) => thumbSky(g, s, p, CONSTELLATION_THUMB, CONSTELLATION_THUMB.slice(1).map((_, i) => [i, i + 1]))));
scene3d(constellation('belier', 'Bélier', ARIES, (g, s, p) => thumbSky(g, s, p, ARIES_THUMB, ARIES.lines)));

/* ══ 5. Nuée — deux nuées d'oiseaux de lumière, la sienne et la tienne, qui volent ensemble ══ */
const NH = 14, NB = 3600;
scene3d({
    id: 'nuee', name: 'Nuée', seed: 17,
    thumb(g, s, p) {
        for (const [cx, cy, c, ph] of [[.42, .4, p.a, 0], [.58, .55, p.b, 2]]) for (let i = 0; i < 260; i++) { const u = i / 260, a = u * 9 + ph, r = s * (.08 + .16 * Math.sin(u * 3.1416)); g.fillStyle = p.css(c, .55); g.fillRect(cx * s + Math.cos(a) * r * 1.6 + (u - .5) * s * .5, cy * s + Math.sin(a * 1.3) * r * .55, 1.1, 1.1); }
    },
    create(S) {
        const { gl, K, G, rnd } = S;
        const leader = (o) => ({ o, x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, tx: 0, ty: 2, tz: 0, hold: 0, spread: .6, sT: .6, swirl: 0, hist: [], acc: 0 });
        const sc = {
            fog: new Float32Array([7, .08, .14]),
            bg: S.bgParams({ glow: new Float32Array([0, .5, 1.2, .13]), glowRole: 'mid', fx: new Float32Array([0, 0, -1, .35]), grad: new Float32Array([-1, 1.2]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, tyside: 0, ty: new Float32Array(4),
            L: [leader(0), leader(1)], uH: new Float32Array(2 * NH * 4), uF: new Float32Array(8),
            build() {
                const D = [];
                for (let f = 0; f < 2; f++) for (let i = 0; i < NB; i++) D.push(f, Math.pow(rnd(), 1.35), rnd(), rnd());
                for (let i = 0; i < 700; i++) D.push(2, rnd(), rnd(), rnd());
                const data = new Float32Array(D);
                this.mesh = K.mesh([['aD', K.buffer(data), 4]], data.length / 4);
                this.prog = K.program(G.COMMON + `
attribute vec4 aD; uniform vec4 uH[${2 * NH}], uF[2]; uniform float uIdle;
vec3 hist(int f, float l){ float x = l * ${NH - 1}.; int i = int(floor(x)); float k = fract(x);
  vec4 a = uH[f * ${NH} + i], b = uH[f * ${NH} + (i + 1 < ${NH} ? i + 1 : i)]; return mix(a.xyz, b.xyz, k); }
void main(){
  if (aD.x > 1.5) { vec3 p = vec3((aD.y - .5) * 12., (aD.z - .5) * 16., -9. + aD.w * 5.); float tw = .5 + .5 * sin(uT * (.4 + aD.w) + aD.y * 60.);
emit(p, .5 + tw * .4, mix(uHi, uA, aD.w), (.08 + .2 * tw) * (1. - uIdle * .4)); return; }
  int f = int(aD.x + .5); vec4 F = uF[f];
  float lag = aD.y * .97, spread = F.x, swirl = F.y, wv = F.z;
  vec3 c0 = hist(f, lag), c1 = hist(f, min(lag + .04, 1.)), vel = c0 - c1;
  float sp = length(vel) + 1e-4; vec3 fw = vel / sp, up = vec3(0., 1., 0.), sd = normalize(cross(fw, up) + vec3(1e-4)), nu = cross(sd, fw);
  // une place dans la nuée : un fuseau étiré dans le sens du vol, qui ondule en vagues de densité
  float a = aD.z * 6.2832, r = sqrt(aD.w);
  vec3 o = (sd * cos(a) * r + nu * sin(a) * r * .55) * spread * (1. - lag * .35);
  o += fw * (aD.w - .5) * spread * .9;
  float wave = sin(dot(o, vec3(3.1, 2.3, 1.7)) * 2.2 - uT * 2.1 * wv + lag * 7.);
  o *= 1. + .32 * wave;
  float sw = swirl * (1.5 - r) * 2.4; o = vec3(o.x * cos(sw * uT) - o.z * sin(sw * uT), o.y, o.x * sin(sw * uT) + o.z * cos(sw * uT));
  vec3 p = c0 + o;
  p += vec3(sin(uT * 1.7 + aD.z * 40.), cos(uT * 1.3 + aD.w * 50.), sin(uT * 1.1 + aD.y * 30.)) * .035;
  vec3 hue = f == 0 ? uA : uB;
  float dense = .5 + .5 * wave, head = 1. - lag;
  emit(p, .85 + dense * .6 + F.w * .6, mix(hue, uHi, .2 + .3 * dense * head + F.w * .3), (.3 + .36 * dense) * (.45 + .55 * head) * (1. - uIdle * .45) + F.w * .25); }`, G.FRAG_PT);
                for (const L of this.L) { L.x = L.o ? -.9 : .9; L.y = 2; for (let i = 0; i < NH; i++) L.hist.push([L.x, L.y - i * .02, 0]); }
            },
            send(L, x, y, k, hold) { const p = finger(this, S, x, y, 0); L.tx = L.x + (p[0] - L.x) * k; L.ty = L.y + (p[1] - L.y) * k; L.tz = .3; L.hold = hold; },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false;
                const k = d.k === undefined ? 1 : Math.max(0, Math.min(1, d.k)), sd = SIDE(d.side), L = this.L[sd];
                if (type === 'typing') { this.typing = !!d.on; this.tyside = sd; if (d.on && Number.isFinite(d.x)) this.send(L, d.x, d.y - 40, .75, 2.5); }
                else if (type === 'msg') { this.send(L, d.x, d.y, .95 * k, 1.3); L.flash = k; }
                else if (type === 'react') { for (const M of this.L) { this.send(M, d.x, d.y, .9 * k, 1.8); M.swirl = 1.6 * k; M.sT = .32; } }
                else if (type === 'seen') { this.send(this.L[1], d.x2, d.y2, .9 * k, 1.1); }
                else if (type === 'reply') { this.send(this.L[0], d.x, d.y, .8 * k, 1.4); this.send(this.L[1], d.x2, d.y2, .8 * k, 1.4); }
                else if (type === 'sleep') this.sleep = true;
            },
            update() {
                const t = S.t, dt = S.dt; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .05) * .3, Math.sin(t * .04) * .15, this.CAMZ, 0, 0, 0);
                quiet(this, S, dt);
                const idle = this.idle, spd = 1 - idle * .55;
                this.L.forEach((L, f) => {
                    // à vide, chaque nuée flâne en haut ; un événement l'appelle, puis elle revient
                    const ph = f * 2.4, wx = Math.sin(t * .23 * spd + ph) * 1.25 + Math.sin(t * .11 + ph * 2) * .4, wy = 2.1 + Math.sin(t * .17 * spd + ph) * .7 - idle * .5, wz = Math.cos(t * .13 + ph) * 1.1;
                    if (L.hold > 0) L.hold -= dt; else { L.tx = wx; L.ty = wy; L.tz = wz; }
                    const kk = 3.2, damp = 2.6;   // un ressort amorti : jamais d'à-coup
                    L.vx += ((L.tx - L.x) * kk - L.vx * damp) * dt; L.vy += ((L.ty - L.y) * kk - L.vy * damp) * dt; L.vz += ((L.tz - L.z) * kk - L.vz * damp) * dt;
                    L.x += L.vx * dt; L.y += L.vy * dt; L.z += L.vz * dt;
                    L.acc += dt; if (L.acc > .12) { L.acc = 0; L.hist.unshift([L.x, L.y, L.z]); L.hist.length = NH; }
                    L.swirl *= Math.exp(-dt * .9); L.sT += ((.62 + idle * .35) - L.sT) * (1 - Math.exp(-dt * .8)); L.spread += (L.sT - L.spread) * (1 - Math.exp(-dt * 3));
                    L.flash = (L.flash || 0) * Math.exp(-dt * 1.6);
                    const typing = this.typing && this.tyside === f ? 1 : 0;
                    for (let i = 0; i < NH; i++) { const h = L.hist[i], o = (f * NH + i) * 4; this.uH[o] = h[0]; this.uH[o + 1] = h[1]; this.uH[o + 2] = h[2]; }
                    // la tête suit la position du moment (pas de saut entre deux relevés)
                    const o0 = f * NH * 4; this.uH[o0] = L.x; this.uH[o0 + 1] = L.y; this.uH[o0 + 2] = L.z;
                    this.uF[f * 4] = L.spread * (1 - typing * .25); this.uF[f * 4 + 1] = L.swirl + typing * .35; this.uF[f * 4 + 2] = spd * (1 + typing * .8); this.uF[f * 4 + 3] = L.flash;
                });
            },
            draw() {
                S.ink = 0; S.blendPoints();
                const u = S.common(this.prog, this.fog); gl.uniform4fv(u.uH, this.uH); gl.uniform4fv(u.uF, this.uF); gl.uniform1f(u.uIdle, this.idle);
                K.draw(this.prog, this.mesh, 0, S.count(this.mesh.n));
            },
        };
        return sc;
    },
});

/* ══ 6. Résonance — une eau de points ; vos messages y font des ondes qui se rencontrent ══ */
const RX = 124, RZ = 80; // the water: dense enough to read as a surface, light enough for a phone
scene3d({
    id: 'resonance', name: 'Résonance', seed: 19,
    thumb(g, s, p) {
        for (let j = 0; j < 22; j++) for (let i = 0; i < 40; i++) { const z = j / 22, x = (i / 40 - .5) * (1 + z * 1.6) + .5, y = .35 + z * .62; const d1 = Math.hypot(x - .35, (y - .62) * 2), d2 = Math.hypot(x - .68, (y - .78) * 2);
            const w = .5 + .25 * Math.sin(d1 * 60) + .25 * Math.sin(d2 * 60); g.fillStyle = p.css(w > .7 ? p.hi : (d1 < d2 ? p.a : p.b), .2 + w * .6); g.fillRect(x * s, y * s, 1.1, 1.1); }
    },
    create(S) {
        const { gl, K, G, rnd } = S, ev = events();
        const sc = {
            fog: new Float32Array([7.5, .07, .12]),
            bg: S.bgParams({ glow: new Float32Array([0, .25, 1.2, .14]), glowRole: 'b', fx: new Float32Array([0, .22, .18, .5]), grad: new Float32Array([-1, 1.1]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, ty: new Float32Array(4),
            build() {
                const D = [];
                for (let j = 0; j < RZ; j++) for (let i = 0; i < RX; i++) D.push(0, (i + rnd() * .3) / RX, (j + rnd() * .3) / RZ, rnd());
                for (let i = 0; i < 500; i++) D.push(1, rnd(), rnd(), rnd());     // gouttes projetées (réaction)
                const data = new Float32Array(D);
                this.mesh = K.mesh([['aD', K.buffer(data), 4]], data.length / 4);
                this.prog = K.program(G.COMMON + `
attribute vec4 aD; uniform vec4 uE[${NE}], uEK[${NE}], uTy; uniform float uIdle, uEA[${NE}];
const float Y0 = -1.15;
float hgt(vec2 q, out float lum, out vec3 hot){
  float h = 0.; lum = 0.; hot = vec3(0.);
  float calm = 1. - uIdle * .8;
  h += (sin(q.x * .9 + uT * .35) * .05 + sin(q.y * 1.3 - uT * .27 + q.x * .4) * .04) * (.4 + .6 * calm);
  for (int i = 0; i < ${NE}; i++) {
vec4 E = uE[i], Q = uEK[i]; float age = E.w, amp = uEA[i]; if (age > 9.) continue;
vec3 c = Q.y < .5 ? uA : uB;
if (Q.x < 1.5) {        // une goutte : des anneaux qui s'élargissent
  float d = length(q - E.xz), front = age * 1.25, env = exp(-age * .45) * amp * (Q.x > .5 ? 1.5 : 1.);
  float w = sin((d - front) * 7.) * exp(-pow((d - front) * 1.1, 2.)) * env / (1. + d * .5);
  h += w * .16; float l = max(w, 0.) * 1.4; lum += l; hot += c * l;
} else {                // lu : un front d'onde qui traverse l'eau de E vers (Q.z, Q.w)
  vec2 a = E.xz, b = Q.zw, ab = normalize(b - a + 1e-4); float s = dot(q - a, ab), front = age * 2.4;
  float w = exp(-pow((s - front) * 2.2, 2.)) * exp(-age * .35) * amp * step(-.5, s);
  h += w * .1; lum += w * .9; hot += c * w * .9;
}
  }
  return h; }
void main(){
  float dim = 1. - uIdle * .45;
  if (aD.x > .5) {          // gouttes projetées par une réaction, qui retombent
vec4 E = uE[0]; float best = 99.; int bi = 0;
for (int i = 0; i < ${NE}; i++) { if (uEK[i].x > .5 && uEK[i].x < 1.5 && uE[i].w < best) { best = uE[i].w; bi = i; } }
vec4 B = uE[0]; vec4 BK = uEK[0]; float ba = uEA[0];
for (int i = 0; i < ${NE}; i++) { if (i == bi) { B = uE[i]; BK = uEK[i]; ba = uEA[i]; } }
float age = B.w - aD.w * .25; if (best > 3. || age < 0.) { emit(vec3(0., 0., -60.), 0., uHi, 0.); return; }
float an = aD.y * 6.2832, v = .8 + aD.z * 1.4, r = age * (.35 + aD.z * .6);
vec3 p = vec3(B.x + cos(an) * r, Y0 + v * age - 2.2 * age * age, B.z + sin(an) * r * .6);
float alive = step(Y0 - .05, p.y) * exp(-age * .9) * ba;
emit(p, .9 + aD.z, mix(BK.y < .5 ? uA : uB, uHi, .5), alive * .8); return; }
  // l'eau : une grille de points, de tout près jusqu'à l'horizon
  float u = aD.y, v = aD.z, zz = 4.7 - v * v * 16.7;
  float wide = (7. - zz) * .62;
  vec2 q = vec2((u - .5) * 2. * wide, zz);
  float lum, hdummy; vec3 hot; float h = hgt(q, lum, hot);
  // on écrit : une pluie fine de son côté
  float dty = length(q - uTy.xy), drop = uTy.z * exp(-dty * dty * 1.2);
  float rain = sin(dty * 18. - uT * 9.) * drop * .5; h += rain * .05; lum += max(rain, 0.) * .7; hot += (uTy.w < .5 ? uA : uB) * max(rain, 0.) * .7;
  vec3 p = vec3(q.x, Y0 + h, q.y);
  float far = smoothstep(-12., 2., zz), crest = smoothstep(.02, .12, h);
  vec3 base = mix(mix(uB, uA, u), uHi, .1 + crest * .4);
  vec3 col = (base * .5 + hot) / max(.5 + lum, 1e-3);
  emit(p, .55 + far * .45 + min(lum, 2.) * .8 + crest * .5, mix(col, uHi, clamp(lum * .3, 0., .55)), ((.12 + .22 * far) * (.6 + .4 * crest) + min(lum, 2.) * .45) * dim); }`, G.FRAG_PT);
            },
            // un point de la conversation → un point sur l'eau (plus bas à l'écran = plus près)
            water(x, y) { const ny = y / S.H, zz = 4.1 - Math.pow(1 - ny, 1.4) * 13, wide = (7 - zz) * .62 * .78; return [(x / S.W * 2 - 1) * wide, zz]; },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false;
                const k = d.k === undefined ? 1 : d.k, sd = SIDE(d.side);
                if (type === 'typing') { this.typing = !!d.on; if (Number.isFinite(d.x) && Number.isFinite(d.y)) { const w = this.water(d.x, d.y); this.ty[0] = w[0]; this.ty[1] = w[1]; } this.ty[3] = sd; }
                else if (type === 'msg') { const w = this.water(d.x, d.y); ev.push(w[0], 0, w[1], 0, sd, 0, 0, k); }
                else if (type === 'react') { const w = this.water(d.x, d.y); ev.push(w[0], 0, w[1], 1, sd, 0, 0, k); }
                else if (type === 'seen' || type === 'reply') { const a = this.water(d.x, Math.max(d.y, S.H * .2)), b = this.water(d.x2, d.y2); ev.push(a[0], 0, a[1], 2, sd, b[0], b[1], k); if (type === 'reply') { ev.push(a[0], 0, a[1], 0, 1, 0, 0, .7 * k); ev.push(b[0], 0, b[1], 0, 0, 0, 0, .7 * k); } }
                else if (type === 'sleep') this.sleep = true;
            },
            update() { const t = S.t; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .04) * .25, 1.1 + Math.sin(t * .05) * .08, this.CAMZ, 0, -.9, -2); ev.step(S.dt); quiet(this, S, S.dt); },
            draw() {
                S.ink = 0; S.blendPoints();
                const u = S.common(this.prog, this.fog); gl.uniform4fv(u.uE, ev.E); gl.uniform4fv(u.uEK, ev.K); gl.uniform1fv(u.uEA, ev.A); gl.uniform4fv(u.uTy, this.ty); gl.uniform1f(u.uIdle, this.idle);
                K.draw(this.prog, this.mesh);
            },
        };
        return sc;
    },
});

/* ══ 7. Circuit — un circuit de lumière ; vos messages y circulent d'un côté à l'autre ══ */
scene3d({
    id: 'circuit', name: 'Circuit', seed: 23,
    thumb(g, s, p) {
        g.lineWidth = 1; g.lineCap = 'round';
        const paths = [[[.1, .2], [.35, .2], [.45, .3], [.45, .55]], [[.9, .15], [.7, .15], [.6, .25], [.6, .7], [.75, .85]], [[.15, .7], [.3, .7], [.4, .8], [.9, .8]], [[.2, .45], [.32, .45]], [[.75, .4], [.9, .4]]];
        paths.forEach((P, i) => { g.strokeStyle = p.css(i % 2 ? p.b : p.a, .6); g.beginPath(); P.forEach(([x, y], j) => (j ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.stroke();
            for (const [x, y] of [P[0], P[P.length - 1]]) { g.fillStyle = p.css(p.hi, .9); g.beginPath(); g.arc(x * s, y * s, 1.8, 0, 6.283); g.fill(); } });
    },
    create(S) {
        const { gl, K, G, rnd } = S, ev = events();
        const sc = {
            fog: new Float32Array([7, .08, .14]),
            bg: S.bgParams({ glow: new Float32Array([0, .2, 1.3, .1]), glowRole: 'a', fx: new Float32Array([0, 0, -1, 0]), grad: new Float32Array([-1, 1.1]) }),
            CAMZ: 7, fov: 1, idle: 0, since: 0, sleep: false, typing: false, ty: new Float32Array(4),
            build() {
                // Des pistes sur une grille, à angles droits et à 45° (comme une carte électronique), sans se croiser.
                const f = Math.tan(this.fov / 2), hh = f * (this.CAMZ + .5), hw = hh * Math.max(.45, S.W / Math.max(1, S.H)), g = .26;
                const NXc = Math.floor(hw * 2 / g), NYc = Math.floor(hh * 2 / g), used = new Set(), key = (i, j) => i + ',' + j;
                const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
                const D = [];
                let tid = 0;
                for (let n = 0; n < 260 && tid < 90; n++) {
                    let i = Math.floor(rnd() * NXc), j = Math.floor(rnd() * NYc); if (used.has(key(i, j))) continue;
                    let dir = [0, 2, 4, 6][Math.floor(rnd() * 4)]; const pts = [[i, j]]; used.add(key(i, j));
                    const steps = 4 + Math.floor(rnd() * 10);
                    for (let s = 0; s < steps; s++) {
                        if (rnd() < .28) dir = (dir + (rnd() < .5 ? 1 : 7)) % 8;
                        const ni = i + DIRS[dir][0], nj = j + DIRS[dir][1];
                        if (ni < 0 || nj < 0 || ni >= NXc || nj >= NYc || used.has(key(ni, nj))) break;
                        i = ni; j = nj; used.add(key(i, j)); pts.push([i, j]);
                    }
                    if (pts.length < 3) continue;
                    const W = pts.map(([a, b]) => [-hw + (a + .5) * g, -hh + (b + .5) * g]);
                    let len = 0; const seg = []; for (let s = 1; s < W.length; s++) { const l = Math.hypot(W[s][0] - W[s - 1][0], W[s][1] - W[s - 1][1]); seg.push(l); len += l; }
                    const step = .034, r0 = rnd();
                    let acc = 0;
                    for (let s = 1; s < W.length; s++) { for (let d = 0; d < seg[s - 1]; d += step) { const k = d / seg[s - 1]; D.push(0, W[s - 1][0] + (W[s][0] - W[s - 1][0]) * k, W[s - 1][1] + (W[s][1] - W[s - 1][1]) * k, Math.min(.999, (acc + d) / len) + Math.floor(r0 * 997)); } acc += seg[s - 1]; }
                    for (const [px, py] of [W[0], W[W.length - 1]]) for (let a = 0; a < 10; a++) D.push(1, px + Math.cos(a / 10 * 6.2832) * .045, py + Math.sin(a / 10 * 6.2832) * .045, r0);
                    tid++;
                }
                for (let i = 0; i < 500; i++) D.push(2, (rnd() - .5) * 12, (rnd() - .5) * 16, rnd());
                const data = new Float32Array(D);
                this.mesh = K.mesh([['aD', K.buffer(data), 4]], data.length / 4);
                this.prog = K.program(G.COMMON + `
attribute vec4 aD; uniform vec4 uE[${NE}], uEK[${NE}], uTy; uniform float uIdle, uEA[${NE}];
float h1(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  float dim = 1. - uIdle * .5, spd = 1. - uIdle * .7;
  if (aD.x > 1.5) { vec3 p = vec3(aD.y, aD.z, -8. + aD.w * 4.); float tw = .5 + .5 * sin(uT * (.4 + aD.w) + aD.y * 9.); emit(p, .5 + tw * .3, mix(uA, uB, aD.w), (.06 + .12 * tw) * dim); return; }
  vec3 p = vec3(aD.y, aD.z, -.5);
  float s = fract(aD.w), tr = floor(aD.w), pad = step(.5, aD.x);
  float side = smoothstep(-1.6, 1.6, p.x);
  vec3 base = mix(uB, uA, side);
  // le courant de tous les jours : un petit paquet de lumière qui suit chaque piste
  float pk = fract(uT * (.05 + h1(tr) * .07) * spd + h1(tr * 3.1)), packet = (1. - pad) * exp(-pow((s - pk) * 22., 2.)) * .8;
  float lum = packet, k; vec3 hot = base * packet;
  for (int i = 0; i < ${NE}; i++) {
vec4 E = uE[i], Q = uEK[i]; float age = E.w, amp = uEA[i]; if (age > 7.) continue;
vec3 c = Q.y < .5 ? uA : uB;
if (Q.x < .5) {         // un message : le signal part de la bulle et se propage dans les pistes
  float d = length(p.xy - E.xy) * 1.15, fr = age * 2.6;
  k = exp(-pow((d - fr) * 3.2, 2.)) * exp(-age * .5) * amp * 1.6 + exp(-d * d * 3.) * exp(-age * 2.) * amp;
} else if (Q.x < 1.5) { // une réaction : le nœud s'allume et rayonne, plusieurs fronts
  float d = length(p.xy - E.xy) * 1.15;
  k = (exp(-pow((d - age * 2.) * 3., 2.)) + exp(-pow((d - max(0., age - .35) * 2.) * 3., 2.)) * .7) * exp(-age * .6) * amp * 1.4 + exp(-d * d * 6.) * exp(-age) * amp * 1.4;
} else {                // lu, réponse : une route s'allume de E à (Q.z, Q.w)
  vec2 a = E.xy, b = Q.zw, ab = b - a; float L = length(ab), h = clamp(dot(p.xy - a, ab) / (L * L), 0., 1.);
  float dl = length(p.xy - (a + ab * h)), head = clamp(age / 1.1, 0., 1.);
  k = exp(-dl * dl * 9.) * step(h, head) * (1. - smoothstep(1.4, 2.8, age)) * 1.3 * amp + exp(-pow(length(p.xy - mix(a, b, head)) * 4., 2.)) * step(age, 1.25) * 1.6 * amp;
}
lum += k; hot += c * k;
  }
  // on écrit : les pistes de son côté clignotent doucement, comme des données qui passent (4 fois par seconde au plus)
  float dty = length(p.xy - uTy.xy), near = exp(-dty * dty * .35) * uTy.z, bit = step(.6, h1(floor(uT * 4.) + tr * 7.3 + floor(s * 9.)));
  lum += near * bit * .55; hot += (uTy.w < .5 ? uA : uB) * near * bit * .55;
  float baseA = (pad > .5 ? .6 : .28) * dim;
  vec3 col = (base * baseA + hot) / max(baseA + lum, 1e-3);
  emit(p, (pad > .5 ? 1.1 : .8) + min(lum, 2.5) * .9, mix(col, uHi, clamp(lum * .25, 0., .5)), baseA + min(lum, 2.2) * .75 * dim); }`, G.FRAG_PT);
            },
            on(type, d) {
                this.since = 0; if (type !== 'sleep') this.sleep = false;
                const k = d.k === undefined ? 1 : d.k, sd = SIDE(d.side), f = (x, y) => finger(this, S, x, y, -.5);
                if (type === 'typing') { this.typing = !!d.on; if (Number.isFinite(d.x) && Number.isFinite(d.y)) { const p = f(d.x, d.y); this.ty[0] = p[0]; this.ty[1] = p[1]; } this.ty[3] = sd; }
                else if (type === 'msg') { const p = f(d.x, d.y); ev.push(p[0], p[1], -.5, 0, sd, 0, 0, k); }
                else if (type === 'react') { const p = f(d.x, d.y); ev.push(p[0], p[1], -.5, 1, sd, 0, 0, k); }
                else if (type === 'seen' || type === 'reply') { const a = f(d.x, Math.max(0, d.y)), b = f(d.x2, d.y2); ev.push(a[0], a[1], -.5, 2, sd, b[0], b[1], k); }
                else if (type === 'sleep') this.sleep = true;
            },
            update() { const t = S.t; S.M.perspective(this.fov, S.W / S.H, .1, 60); S.M.lookAt(Math.sin(t * .05) * .2, Math.sin(t * .04) * .12, this.CAMZ, 0, 0, 0); ev.step(S.dt); quiet(this, S, S.dt); },
            draw() {
                S.ink = 0; S.blendPoints();
                const u = S.common(this.prog, this.fog); gl.uniform4fv(u.uE, ev.E); gl.uniform4fv(u.uEK, ev.K); gl.uniform1fv(u.uEA, ev.A); gl.uniform4fv(u.uTy, this.ty); gl.uniform1f(u.uIdle, this.idle);
                K.draw(this.prog, this.mesh);
            },
        };
        return sc;
    },
});

/** The eight scenes, by id. */
export const SCENES = Object.fromEntries(LIST.map((d) => [d.id, d])) as Record<SceneId, SceneDef>;
