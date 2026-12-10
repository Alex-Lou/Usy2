import { lookOf, looksIn, MATS, MAX_LOOKS, unpack, type Anim, type Ink, type Item, type StickerRecipe, type StrokeLook } from "./recipe";

/**
 * (⚗) The material engine: a sticker's recipe drawn as glass, chrome, jelly… (validated mock-up,
 * docs/maquettes/atelier). One engine for Mojilab and MemoChat:
 *   1. the recipe is drawn in two layers, the material (a white mask) and the ink on it;
 *   2. the mask is blurred into a height map (a soft, inflated volume);
 *   3. a WebGL shader reads the slope as a normal and lights it as the material asks;
 *   4. glow (or a drop shadow) and the animation's movement are laid out in Canvas2D.
 * Pure drawing: no React, no network. Where WebGL is missing or fails, a flat drawing in the same
 * colours (never nothing), and it is said once in the console.
 * The caller paces it: 30 frames a second at most, only while seen, still when the phone asks for
 * less motion ({@code animate} false).
 * Kept between frames, for each recipe (a few at once, see SHAPES: several stickers on the screen do
 * not redraw each other's): the masks, the height map and the halo, made again only when its shape
 * changes (a blink, a stroke drawing itself); otherwise a frame is only the shader and the movement
 * (and the textures sent again when another sticker was drawn in between).
 * Strokes of their own material or colour (recipe version 2): each look gets its own mask (each
 * pixel to the stroke drawn last there), made with the others; a frame lights them one after the
 * other on the shared volume, then the ink. One look only (the sticker's, or the one all strokes
 * have): drawn as before, in that look. At most MAX_LOOKS masks (more: all in the sticker's look).
 */

const S = 512;
/** The ink colours (also the workshop's swatches). */
/** One turn of each animation, in seconds (a GIF loops on it; a sticker in the conversation plays a few). */
export const LOOP: Record<Anim, number> = { none: 0, breathe: 2.86, bounce: 1.9, float: 3.7, beat: 2.3, blink: 3.2, wave: 2.51, sparkle: 2.9, draw: 3.4 };

export const INK: Record<Ink, string> = { ink: "#1a1022", white: "#ffffff", pink: "#ff7aa8", blush: "#ff6f9f", red: "#e0245e" };

const VS = `attribute vec2 p; varying vec2 v; void main(){ v = p*.5+.5; v.y = 1.-v.y; gl_Position = vec4(p,0.,1.); }`;
const FS = `precision highp float;
varying vec2 v;
uniform sampler2D tM, tH, tI;
uniform vec3 col; uniform int mat; uniform float t, wave, px; uniform vec2 lp;
uniform int uPass; /* 0: all at once; 1: one look's material, without the ink; 2: the ink alone */
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float hgt(vec2 u){ vec4 ink = texture2D(tI, u); float dark = 1. - dot(ink.rgb, vec3(.33));
  return texture2D(tH, u).a - ink.a * dark * .1; }
vec3 env(vec3 r){
  float y = r.y * 1.35 + .2;
  vec3 sky = mix(vec3(.42,.47,.55), vec3(.97,.98,1.), smoothstep(-.05, .8, y));
  vec3 gnd = mix(vec3(.05,.055,.07), vec3(.22,.23,.27), smoothstep(-1., -.1, y));
  vec3 c = y > 0. ? sky : gnd;
  c *= 1. - .55*exp(-abs(y)*16.);
  float box = smoothstep(.16, .1, abs(r.x + .42)) * smoothstep(.15, .3, y) * smoothstep(.98, .85, y);
  float box2 = smoothstep(.07, .04, abs(r.x - .5)) * smoothstep(.0, .25, y);
  return c + vec3(1.8)*box + vec3(1.)*box2;
}
void main(){
  vec2 u = v;
  if (wave > 0.) u += vec2(sin(u.y*13. + t*5.), cos(u.x*11. + t*4.)) * .011 * wave;
  float m = uPass == 2 ? 0. : texture2D(tM, u).a;
  vec4 ink = uPass == 1 ? vec4(0.) : texture2D(tI, u);
  if (m < .003 && ink.a < .003) { gl_FragColor = vec4(0.); return; }
  float h = hgt(u);
  float e = px * 3.;
  float dx = hgt(u + vec2(e, 0.)) - hgt(u - vec2(e, 0.));
  float dy = hgt(u + vec2(0., e)) - hgt(u - vec2(0., e));
  float k = mat == 0 ? 5.5 : 4.;
  vec3 N = normalize(vec3(-dx*k, dy*k, 1.));
  vec3 V = vec3(0., 0., 1.);
  vec3 L = normalize(vec3(lp, .9));
  vec3 Hh = normalize(L + V);
  vec3 Rr = reflect(-V, N);
  float ndv = clamp(N.z, 0., 1.);
  float fres = pow(1. - ndv, 3.);
  float dif = max(dot(N, L), 0.);
  float sp = pow(max(dot(N, Hh), 0.), 90.);
  if (uPass == 2) {
    vec3 inkOnly = ink.rgb * (.75 + .3*dif) + vec3(pow(max(dot(N, Hh), 0.), 60.)) * (mat == 7 ? 0. : .5);
    gl_FragColor = vec4(clamp(inkOnly, 0., 1.), ink.a);
    return;
  }
  vec3 c; float a = m;
  if (mat == 0) {
    vec3 tint = mix(col, vec3(1.), .3) * .7;
    float back = pow(max(dot(normalize(N.xy + 1e-4), -normalize(lp)), 0.), 1.5) * (1. - ndv) * 1.6;
    c = mix(tint, env(Rr), .25 + fres*.75) + mix(col, vec3(1.), .3) * back + vec3(sp * 2.5);
    float edge = 1. - smoothstep(.0, .14, h);
    c = mix(c, col * .5, edge * .45);
    a = m * clamp(.5 + fres * .6 + edge * .4 + back * .3 + sp * 2., 0., 1.);
  } else if (mat == 1) {
    c = env(Rr);
    c = pow(c, vec3(1.25)) * mix(vec3(1.), .55 + col, .22) + vec3(sp * 1.5);
  } else if (mat == 2) {
    float st = noise(vec2(u.x*5., u.y*520.))*.6 + noise(vec2(u.x*30., u.y*1400.))*.4;
    vec3 base = mix(vec3(.62,.64,.67), col, .28);
    vec3 T = normalize(vec3(1., 0., 0.) - N * N.x);
    float th = dot(T, Hh);
    float an = pow(sqrt(max(1. - th*th, 0.)), 70.);
    c = base * (.3 + .6*dif) * (.82 + .36*st) + vec3(an) * (.55 + .7*st) + env(Rr) * .18 + fres * .25;
  } else if (mat == 3) {
    float th = smoothstep(.0, .85, h);
    vec3 deep = col * col * .75, lite = mix(col, vec3(1.), .3);
    c = mix(lite, deep, th * .75) * (.72 + .38*dif);
    c += col * .55 * pow(1. - th, 2.) * .7;
    float s2 = pow(max(dot(N, Hh), 0.), 9.);
    c += vec3(sp * 1.6 + s2 * .14) + fres * .2;
    c += step(.992, hash(floor(u * 260.))) * th * .4;
    a = m * clamp(.86 + .14*th + sp, 0., 1.);
  } else if (mat == 4) {
    vec3 film = .5 + .5*cos(6.2831*(vec3(0., .33, .67) + (1. - ndv)*1.3 + h*.7 + u.x*.35));
    vec3 base = mix(mix(vec3(.95,.94,.97), film, .42), col, .14);
    c = base * (.6 + .45*dif) + vec3(pow(max(dot(N, Hh), 0.), 35.) * .7) + env(Rr) * .08;
  } else if (mat == 5) {
    float fib = noise(u * 470.), fib2 = noise(u * 170. + 3.);
    float sheen = pow(1. - ndv, 2.2);
    c = col * .6 * (.5 + .6*dif) * (.8 + .4*fib) + mix(col, vec3(1.), .45) * sheen * (.7 + .5*fib2) * 1.2;
    vec2 j = (vec2(noise(u*330.), noise(u*330. + 7.)) - .5) * px * 7.;
    a = texture2D(tM, u + j).a;
  } else if (mat == 6) {
    float ang = N.x*1.6 + N.y*1.1 + (u.x + u.y)*2.2 + t*.25;
    vec3 rb = .5 + .5*cos(6.2831*(vec3(0., .33, .67) + ang));
    vec2 cell = floor(u * 150.);
    float gli = step(.982, hash(cell)) * (.5 + .5*sin(t*6. + hash(cell + 3.)*40.));
    c = mix(env(Rr) * .7, rb, .55) * (.75 + .35*dif) + vec3(sp * 1.4) + gli * 1.3;
  } else if (mat == 7) {
    float g = noise(u * 380.)*.55 + noise(u * 110.)*.45;
    c = mix(col, vec3(1.), .38) * mix(.72, 1.06, g) * (.88 + .14*dif);
    a = m * smoothstep(.3, .62, g + h * 1.1 + .12);
  } else {
    float core = smoothstep(.25, .8, h);
    c = mix(col * 1.15, vec3(1.), core * .85) + vec3(pow(max(dot(N, Hh), 0.), 40.) * .6);
  }
  vec3 inkc = ink.rgb * (.75 + .3*dif) + vec3(pow(max(dot(N, Hh), 0.), 60.)) * (mat == 7 ? 0. : .5);
  c = mix(c, inkc, ink.a);
  a = max(a, ink.a);
  gl_FragColor = vec4(clamp(c, 0., 1.), a);
}`;

const canvas = (w = S, h = S) => Object.assign(document.createElement("canvas"), { width: w, height: h });

/** Recipes whose layers are kept at once (about 4 MB each): the stickers on the screen, the last ones seen. */
const SHAPES = 6;

/** One look's own mask (strokes of several looks only). */
interface Layer {
  look: StrokeLook;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** One recipe's layers: its material mask, its ink, its height map, its halo, and what they were made for. */
interface Shape {
  mat: HTMLCanvasElement;
  ink: HTMLCanvasElement;
  height: HTMLCanvasElement;
  halo: HTMLCanvasElement;
  cMat: CanvasRenderingContext2D;
  cInk: CanvasRenderingContext2D;
  cH: CanvasRenderingContext2D;
  cHalo: CanvasRenderingContext2D;
  key: { neon: boolean; blink: number; progress: number; base: string } | null;
  haloKey: string;
  /** Its looks, in the order first drawn (at least the sticker's own). */
  looks: StrokeLook[];
  /** One mask per look when there are several (the canvases kept for the next time); else none in use. */
  layers: Layer[];
  /** Layers in use (0 when one look: the material mask alone). */
  nLayers: number;
  hasInk: boolean;
}

function newShape(): Shape {
  const mat = canvas(), ink = canvas(), height = canvas(), halo = canvas();
  return {
    mat, ink, height, halo,
    cMat: mat.getContext("2d")!, cInk: ink.getContext("2d")!, cH: height.getContext("2d")!, cHalo: halo.getContext("2d")!,
    key: null, haloKey: "", looks: [], layers: [], nLayers: 0, hasInk: false,
  };
}

/**
 * The looks of a recipe's material strokes, in the order first drawn; the sticker's own when none, or
 * when there are more than MAX_LOOKS (refused by the server and the workshop: then all in the sticker's).
 */
function looksOf(r: StickerRecipe): StrokeLook[] {
  const seen = looksIn(r);
  return seen.size && seen.size <= MAX_LOOKS ? [...seen.values()] : [{ mat: r.mat, hue: r.hue }];
}
const sameLook = (a: StrokeLook, b: StrokeLook) => a.mat === b.mat && a.hue === b.hue;

/** The shader's colour for a look. */
function colourOf(look: StrokeLook): [number, number, number] {
  const metal = look.mat === "chrome" || look.mat === "brushed";
  return hsl2rgb(look.hue, metal ? 55 : 88, look.mat === "gummy" ? 55 : 58);
}

function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  s /= 100;
  l /= 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function bbox(pts: [number, number][]): [number, number, number, number] {
  let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const [x, y] of pts) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

/** A smooth path through the points (quadratic curves through the middles). */
function trace(ctx: CanvasRenderingContext2D, pts: [number, number][], closed: boolean) {
  ctx.beginPath();
  if (pts.length === 1) {
    ctx.arc(pts[0][0] * S, pts[0][1] * S, 0.5, 0, 7);
    return;
  }
  ctx.moveTo(pts[0][0] * S, pts[0][1] * S);
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    ctx.quadraticCurveTo(pts[i][0] * S, pts[i][1] * S, mx * S, my * S);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0] * S, last[1] * S);
  if (closed) ctx.closePath();
}

/** What moves for an animation at time t (seconds). */
interface Pose {
  scale: number;
  dy: number;
  rot: number;
  sx: number;
  sy: number;
  wave: number;
  blink: number;
  progress: number;
  light: [number, number];
}
function poseOf(anim: Anim, t: number, animate: boolean): Pose {
  const p: Pose = { scale: 1, dy: 0, rot: 0, sx: 1, sy: 1, wave: 0, blink: 0, progress: 1, light: [-0.45, 0.55] };
  if (!animate || anim === "none") return p;
  if (anim === "breathe") p.scale = 1 + 0.045 * Math.sin(t * 2.2);
  if (anim === "bounce") {
    const b = Math.abs(Math.sin(t * 3.3));
    p.dy = -b * 34;
    p.sy = b < 0.2 ? 1 - (0.2 - b) * 0.5 : 1 + 0.03 * b;
    p.sx = 2 - p.sy;
  }
  if (anim === "float") {
    p.dy = Math.sin(t * 1.7) * 11;
    p.rot = Math.sin(t * 1.1) * 0.05;
  }
  if (anim === "beat") {
    const b = t % 1.15;
    p.scale = 1 + 0.1 * Math.exp(-(((b - 0.1) / 0.055) ** 2)) + 0.065 * Math.exp(-(((b - 0.32) / 0.055) ** 2));
  }
  if (anim === "blink") {
    const b = t % 3.2;
    p.blink = b > 2.9 ? Math.sin(((b - 2.9) / 0.3) * Math.PI) : 0;
  }
  if (anim === "wave") p.wave = 1;
  if (anim === "sparkle") p.light = [-0.45 + 0.55 * Math.sin(t * 1.3), 0.55 + 0.35 * Math.cos(t * 1.1)];
  else p.light = [p.light[0] + 0.08 * Math.sin(t * 0.6), p.light[1]];
  if (anim === "draw") p.progress = Math.min(1, (t % 3.4) / 2.2);
  return p;
}

export class StickerEngine {
  private static one: StickerEngine | null = null;
  /** The engine (made once, its canvases kept). */
  static shared(): StickerEngine {
    StickerEngine.one ??= new StickerEngine();
    return StickerEngine.one;
  }

  private readonly tint = canvas();
  private readonly small = canvas(256, 256);
  /** Each recipe's layers (by its items), the least recently drawn first; at most SHAPES. */
  private readonly shapes = new Map<Item[], Shape>();
  /** Whose layers the textures hold now (sent again when another one is drawn). */
  private onGpu: Shape | null = null;
  private readonly glCanvas = canvas();
  private readonly cTint = this.tint.getContext("2d")!;
  private readonly cSmall = this.small.getContext("2d")!;
  private gl: WebGLRenderingContext | null = null;
  private uni: Record<string, WebGLUniformLocation | null> = {};
  private textures: WebGLTexture[] = [];
  /** The looks' masks on the GPU (strokes of several looks), sent with the shape's other layers. */
  private lookTextures: WebGLTexture[] = [];
  private readonly glints = new WeakMap<Item[], [number, number, number][]>();
  private warned = false;

  private constructor() {
    // Lost (Android takes it back, the app in the background): drawn flat at once; given back: lit again.
    this.glCanvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.fail(new Error("contexte WebGL perdu"));
    });
    this.glCanvas.addEventListener("webglcontextrestored", () => this.startGl());
    this.startGl();
  }

  private startGl() {
    this.textures = [];
    this.lookTextures = []; // the old context's are gone with it
    this.onGpu = null;
    try {
      this.initGl();
    } catch (e) {
      this.fail(e);
    }
  }

  /** One frame of the sticker into ctx (size × size); t in seconds. */
  render(ctx: CanvasRenderingContext2D, size: number, r: StickerRecipe, t = 0, animate = false): void {
    const pose = poseOf(r.anim, t, animate);
    const blink = Math.round(pose.blink * 50) / 50, progress = Math.round(pose.progress * 100) / 100;
    const shape = this.shapeOf(r.items);
    const k0 = shape.key;
    const base = `${r.mat}:${r.hue}`; // the look of strokes without their own
    if (!k0 || k0.neon !== r.neon || k0.blink !== blink || k0.progress !== progress || k0.base !== base) {
      this.rasterize(shape, r, { ...pose, blink, progress });
      shape.key = { neon: r.neon, blink, progress, base };
      shape.haloKey = "";
      if (this.onGpu === shape) this.onGpu = null;
    }
    const several = shape.nLayers > 1;
    const lit = this.gl && !several ? this.shade(shape, t, pose) : false;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    const k = size / S;
    ctx.translate(size / 2, size / 2 + pose.dy * k);
    ctx.rotate(pose.rot);
    ctx.scale(pose.scale * pose.sx, pose.scale * pose.sy);
    ctx.translate(-size / 2, -size / 2 + (pose.sy < 1 ? (1 - pose.sy) * size * 0.3 : 0));
    if (r.glow || r.shadow || shape.looks.some((l) => l.mat === "neon")) this.halo(ctx, size, r, shape);
    if (several) {
      if (!(this.gl && this.shadeLayers(ctx, size, shape, r, t, pose))) this.flatLayers(ctx, size, shape);
    } else if (lit) ctx.drawImage(this.glCanvas, 0, 0, size, size);
    else this.flat(ctx, size, shape);
    if (r.anim === "sparkle" && animate) this.sparkles(ctx, size, t, r.items, shape);
    ctx.restore();
  }

  /** This recipe's layers: kept ones, or the least recently drawn ones taken over (blank) once SHAPES are kept. */
  private shapeOf(items: Item[]): Shape {
    let shape = this.shapes.get(items);
    if (shape) {
      this.shapes.delete(items); // most recently drawn: last
    } else if (this.shapes.size >= SHAPES) {
      const [oldest, taken] = this.shapes.entries().next().value!;
      this.shapes.delete(oldest);
      if (this.onGpu === taken) this.onGpu = null;
      shape = Object.assign(taken, { key: null, haloKey: "", nLayers: 0 });
    } else {
      shape = newShape();
    }
    this.shapes.set(items, shape);
    return shape;
  }

  private rasterize(shape: Shape, r: StickerRecipe, pose: Pose) {
    const { cMat, cInk, cH } = shape;
    cMat.clearRect(0, 0, S, S);
    cInk.clearRect(0, 0, S, S);
    shape.looks = looksOf(r);
    shape.hasInk = r.items.some((it) => it.l === "ink");
    shape.nLayers = shape.looks.length > 1 ? shape.looks.length : 0;
    for (let j = 0; j < shape.nLayers; j++) {
      if (!shape.layers[j]) {
        const c = canvas();
        shape.layers[j] = { look: shape.looks[j], canvas: c, ctx: c.getContext("2d")! };
      }
      shape.layers[j].look = shape.looks[j];
      shape.layers[j].ctx.clearRect(0, 0, S, S);
    }
    // Masks no longer used given back at once (1 MB each), not kept for later.
    for (const ly of shape.layers.splice(shape.nLayers)) ly.canvas.width = ly.canvas.height = 0;
    const layers = shape.layers.slice(0, shape.nLayers);
    const cut = (c: CanvasRenderingContext2D, it: Item, frac: number, blink: number) => {
      c.save();
      c.globalCompositeOperation = "destination-out";
      this.drawItem(c, { ...it, l: "mat" }, r.neon, frac, blink);
      c.restore();
    };
    const f = pose.progress * r.items.length;
    r.items.forEach((it, i) => {
      if (i > f) return;
      const frac = Math.min(1, f - i);
      if (it.l === "erase") {
        for (const c of [cMat, cInk]) cut(c, it, frac, 0);
        for (const ly of layers) cut(ly.ctx, it, frac, 0);
      } else {
        this.drawItem(it.l === "ink" ? cInk : cMat, it, r.neon, frac, pose.blink);
        if (it.l === "mat" && layers.length) {
          // Its look's mask gets it, the others lose it: each pixel to the stroke drawn last there.
          const look = lookOf(it, r);
          for (const ly of layers) {
            if (sameLook(ly.look, look)) this.drawItem(ly.ctx, it, r.neon, frac, pose.blink);
            else cut(ly.ctx, it, frac, pose.blink);
          }
        }
      }
    });
    // Height: a broad dome (blurred small, cheap) and two finer blurs: a soft pillow.
    cH.clearRect(0, 0, S, S);
    const [b1, b2] = r.neon ? [7, 2.5] : [17, 5];
    if (!r.neon) {
      this.cSmall.clearRect(0, 0, 256, 256);
      this.cSmall.filter = "blur(22px)";
      this.cSmall.drawImage(shape.mat, 0, 0, 256, 256);
      this.cSmall.filter = "none";
      cH.globalAlpha = 0.4;
      cH.drawImage(this.small, 0, 0, S, S);
      cH.globalCompositeOperation = "lighter";
    }
    cH.filter = `blur(${b1}px)`;
    cH.globalAlpha = r.neon ? 0.6 : 0.35;
    cH.drawImage(shape.mat, 0, 0);
    cH.filter = `blur(${b2}px)`;
    cH.globalAlpha = r.neon ? 0.5 : 0.3;
    cH.globalCompositeOperation = "lighter";
    cH.drawImage(shape.mat, 0, 0);
    cH.filter = "none";
    cH.globalAlpha = 1;
    cH.globalCompositeOperation = "source-over";
  }

  private drawItem(ctx: CanvasRenderingContext2D, it: Item, neon: boolean, frac: number, blink: number) {
    const all = unpack(it.p);
    if (!all.length) return;
    ctx.save();
    if (it.part === "eye" && blink > 0) {
      const b = bbox(all), cy = ((b[1] + b[3]) / 2) * S;
      ctx.translate(0, cy);
      ctx.scale(1, 1 - 0.92 * blink);
      ctx.translate(0, -cy);
    }
    const pts = frac < 1 ? all.slice(0, Math.max(1, Math.ceil(all.length * frac))) : all;
    const colour = it.l === "ink" ? INK[it.c ?? "ink"] : "#ffffff";
    ctx.strokeStyle = ctx.fillStyle = colour;
    ctx.lineCap = ctx.lineJoin = "round";
    if (it.blur) ctx.filter = `blur(${it.blur}px)`;
    if (it.a != null && it.a < 100) ctx.globalAlpha = it.a / 100;
    if (it.k === "fill" && frac >= 1 && !(neon && it.l === "mat")) {
      trace(ctx, pts, true);
      ctx.fill();
    } else {
      trace(ctx, pts, it.k === "fill" && frac >= 1);
      ctx.lineWidth = (it.k === "fill" ? (neon ? 0.032 : 0.012) : it.w / 4096) * S;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Its glow (or neon light) behind it, or a soft shadow under it: blurred once per shape and colour.
   * Each look glows in its own colour (all with Glow, else its neon strokes); the others cast the shadow.
   */
  private halo(ctx: CanvasRenderingContext2D, size: number, r: StickerRecipe, shape: Shape) {
    const masks = shape.nLayers ? shape.layers.slice(0, shape.nLayers).map((ly) => ({ look: ly.look, mask: ly.canvas })) : [{ look: shape.looks[0], mask: shape.mat }];
    const glows = (l: StrokeLook) => r.glow || l.mat === "neon";
    const key = masks.map(({ look }) => (glows(look) ? `glow:${look.hue}` : "shadow")).join(",") + (r.shadow ? "" : ":flat");
    if (key !== shape.haloKey) {
      const { cTint } = this;
      const { cHalo } = shape;
      cHalo.clearRect(0, 0, S, S);
      const tinted = (list: HTMLCanvasElement[], fill: string) => {
        cTint.clearRect(0, 0, S, S);
        cTint.globalCompositeOperation = "source-over";
        for (const m of list) cTint.drawImage(m, 0, 0);
        cTint.globalCompositeOperation = "source-in";
        cTint.fillStyle = fill;
        cTint.fillRect(0, 0, S, S);
        cTint.globalCompositeOperation = "source-over";
      };
      for (const { look, mask } of masks) {
        if (!glows(look)) continue;
        tinted([mask], `hsl(${look.hue} 95% 60%)`);
        cHalo.filter = "blur(22px)";
        cHalo.globalAlpha = 0.85;
        cHalo.drawImage(this.tint, 0, 0);
        cHalo.filter = "blur(7px)";
        cHalo.globalAlpha = 0.7;
        cHalo.drawImage(this.tint, 0, 0);
      }
      const shaded = masks.filter(({ look }) => !glows(look)).map(({ mask }) => mask);
      if (r.shadow && shaded.length) {
        tinted(shaded, "#000000");
        cHalo.filter = "blur(9px)";
        cHalo.globalAlpha = 0.5;
        cHalo.drawImage(this.tint, 0, 10);
      }
      cHalo.filter = "none";
      cHalo.globalAlpha = 1;
      shape.haloKey = key;
    }
    ctx.drawImage(shape.halo, 0, 0, size, size);
  }

  /** Without WebGL: the shape in its colour (its one look, maybe not the sticker's), the ink on it. */
  private flat(ctx: CanvasRenderingContext2D, size: number, shape: Shape) {
    const { cTint } = this;
    cTint.globalCompositeOperation = "source-over";
    cTint.clearRect(0, 0, S, S);
    cTint.drawImage(shape.mat, 0, 0);
    cTint.globalCompositeOperation = "source-in";
    cTint.fillStyle = `hsl(${shape.looks[0].hue} 80% 62%)`;
    cTint.fillRect(0, 0, S, S);
    cTint.globalCompositeOperation = "source-over";
    cTint.drawImage(shape.ink, 0, 0);
    ctx.drawImage(this.tint, 0, 0, size, size);
  }

  /** Without WebGL, several looks: each mask in its colour, the ink on them. */
  private flatLayers(ctx: CanvasRenderingContext2D, size: number, shape: Shape) {
    const { cTint } = this;
    for (const ly of shape.layers.slice(0, shape.nLayers)) {
      cTint.globalCompositeOperation = "source-over";
      cTint.clearRect(0, 0, S, S);
      cTint.drawImage(ly.canvas, 0, 0);
      cTint.globalCompositeOperation = "source-in";
      cTint.fillStyle = `hsl(${ly.look.hue} 80% 62%)`;
      cTint.fillRect(0, 0, S, S);
      cTint.globalCompositeOperation = "source-over";
      ctx.drawImage(this.tint, 0, 0, size, size);
    }
    ctx.drawImage(shape.ink, 0, 0, size, size);
  }

  /** Little four-point stars that come and go on the shape. */
  private sparkles(ctx: CanvasRenderingContext2D, size: number, t: number, items: Item[], shape: Shape) {
    let pts = this.glints.get(items);
    if (!pts) {
      pts = [];
      const d = shape.cMat.getImageData(0, 0, S, S).data;
      for (let n = 0; n < 400 && pts.length < 7; n++) {
        const x = (Math.random() * S) | 0, y = (Math.random() * S) | 0;
        if (d[(y * S + x) * 4 + 3] > 200) pts.push([x / S, y / S, Math.random() * 6]);
      }
      this.glints.set(items, pts);
    }
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const [x, y, ph] of pts) {
      const a = Math.max(0, Math.sin(t * 2.4 + ph * 3)) ** 3;
      if (a < 0.02) continue;
      const r = size * 0.05 * a, cx = x * size, cy = y * size;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(1, "#ffffff00");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx, cy, cx + r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + r);
      ctx.quadraticCurveTo(cx, cy, cx - r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - r);
      ctx.fill();
    }
    ctx.restore();
  }

  private initGl() {
    const gl = this.glCanvas.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, alpha: true, antialias: false });
    if (!gl) throw new Error("WebGL indisponible");
    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link");
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    for (const n of ["tM", "tH", "tI", "col", "mat", "t", "wave", "px", "lp", "uPass"]) this.uni[n] = gl.getUniformLocation(prog, n);
    ["tM", "tH", "tI"].forEach((n, i) => {
      const tx = gl.createTexture()!;
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, tx);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.uniform1i(this.uni[n], i);
      this.textures.push(tx);
    });
    this.gl = gl;
  }

  /** Lit by the shader; false when it could not be (then drawn flat). */
  private shade(shape: Shape, t: number, pose: Pose): boolean {
    const gl = this.gl;
    if (!gl) return false;
    // Lost before its event comes: what it would draw is nothing (every picture blank, all alike).
    if (gl.isContextLost()) {
      this.fail(new Error("contexte WebGL perdu"));
      return false;
    }
    try {
      if (this.onGpu !== shape) {
        [shape.mat, shape.height, shape.ink].forEach((c, i) => {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, this.textures[i]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        });
        this.onGpu = shape;
      }
      gl.viewport(0, 0, S, S);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // Its one look: the sticker's, or the one all its strokes have of their own.
      gl.uniform1i(this.uni.uPass, 0);
      gl.uniform3fv(this.uni.col, colourOf(shape.looks[0]));
      gl.uniform1i(this.uni.mat, MATS.indexOf(shape.looks[0].mat));
      gl.uniform1f(this.uni.t, t);
      gl.uniform1f(this.uni.wave, pose.wave);
      gl.uniform1f(this.uni.px, 1 / S);
      gl.uniform2fv(this.uni.lp, pose.light);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    } catch (e) {
      this.fail(e);
      return false;
    }
  }

  /**
   * Several looks, lit one after the other into ctx (already moved), on the shared volume, then the
   * ink; false when it could not be (then drawn flat). The masks are sent once per shape, like the rest
   * (another shape drawn next sends its own again, texture unit 0 included).
   */
  private shadeLayers(ctx: CanvasRenderingContext2D, size: number, shape: Shape, r: StickerRecipe, t: number, pose: Pose): boolean {
    const gl = this.gl;
    if (!gl) return false;
    if (gl.isContextLost()) {
      this.fail(new Error("contexte WebGL perdu"));
      return false;
    }
    try {
      const layers = shape.layers.slice(0, shape.nLayers);
      if (this.onGpu !== shape) {
        [shape.height, shape.ink].forEach((c, i) => {
          gl.activeTexture(gl.TEXTURE1 + i);
          gl.bindTexture(gl.TEXTURE_2D, this.textures[i + 1]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        });
        gl.activeTexture(gl.TEXTURE0);
        layers.forEach((ly, j) => {
          this.lookTextures[j] ??= this.newTexture(gl);
          gl.bindTexture(gl.TEXTURE_2D, this.lookTextures[j]);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ly.canvas);
        });
        this.onGpu = shape;
      }
      gl.viewport(0, 0, S, S);
      gl.clearColor(0, 0, 0, 0);
      gl.uniform1f(this.uni.t, t);
      gl.uniform1f(this.uni.wave, pose.wave);
      gl.uniform1f(this.uni.px, 1 / S);
      gl.uniform2fv(this.uni.lp, pose.light);
      gl.uniform1i(this.uni.uPass, 1);
      gl.activeTexture(gl.TEXTURE0);
      layers.forEach((ly, j) => {
        gl.bindTexture(gl.TEXTURE_2D, this.lookTextures[j]);
        gl.uniform3fv(this.uni.col, colourOf(ly.look));
        gl.uniform1i(this.uni.mat, MATS.indexOf(ly.look.mat));
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        ctx.drawImage(this.glCanvas, 0, 0, size, size);
      });
      if (shape.hasInk) {
        gl.uniform1i(this.uni.uPass, 2);
        gl.uniform1i(this.uni.mat, MATS.indexOf(r.mat));
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        ctx.drawImage(this.glCanvas, 0, 0, size, size);
      }
      return true;
    } catch (e) {
      this.fail(e);
      return false;
    }
  }

  private newTexture(gl: WebGLRenderingContext): WebGLTexture {
    const tx = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tx;
  }

  private fail(e: unknown) {
    this.gl = null;
    if (this.warned) return;
    this.warned = true;
    console.warn("Mojilab : rendu des matières indisponible, dessin à plat", e);
  }
}
