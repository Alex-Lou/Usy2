/**
 * The living scene's engine (loaded only when a scene is on): a small WebGL runtime for the particle
 * scenes of scenes.ts. Drawn over my own background, never instead of it: the canvas keeps a zero
 * alpha and only colour, so the page adds its light over what is under it (premultiplied: colour +
 * background), with no blend mode for the phone to recompose the whole screen with on every image.
 * MemoChat in light: its alpha too, so it shows as ink over the page.
 *
 * Steady and light on the phone: run in its own worker when it can (sceneWorker.ts: whatever the page
 * is doing, a message being shown, the scene keeps its pace), at an even 30 images a second (24 once
 * nothing has happened for a minute), nothing while the app is hidden, its size told only when it
 * changes, fewer pixels and particles on a phone, a quality that steps down by itself when frames
 * come late (and never back and forth), a still image when the phone asks for less motion. A lost GPU
 * context stops it quietly and starts again after.
 */
import { SCENES } from "./scenes";
import type { SceneId } from "./messageScene";
import type { GlAttr, GlKit, GlMesh, GlProgram, SceneEventData, SceneEventType, SceneInstance, ScenePalette, SceneRuntime, SkyChoice } from "./sceneTypes";

/** The scene's handle (SceneLayer on the page, or sceneWorker.ts). */
export interface SceneHandle {
  on(type: SceneEventType, d: SceneEventData): void;
  setPalette(p: SceneColors): void;
  resize(width: number, height: number): void; // CSS px
  setVisible(visible: boolean): void; // the app hidden: no images at all
  destroy(): void;
}

// Particles: a round sprite, a core and a halo.
const FRAG_PT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vCol; varying float vA;
void main(){ vec2 d = gl_PointCoord - .5; float r = dot(d, d);
  if (r > .25) discard;
  float core = exp(-r * 38.), halo = exp(-r * 9.);
  float a = (core * .9 + halo * .35) * vA;
  gl_FragColor = vec4(vCol * (1. + core * .6), min(a, 1.)); }`;
// The head of every particle shader (uFog: start, slope, floor of the fog).
const COMMON = `precision highp float;
uniform mat4 uProj, uView; uniform float uT, uDpr; uniform vec3 uA, uB, uHi, uFog;
varying vec3 vCol; varying float vA;
void emit(vec3 p, float sz, vec3 col, float a){
  vec4 v = uView * vec4(p, 1.); gl_Position = uProj * v;
  float persp = 4.2 / max(.4, -v.z);
  gl_PointSize = max(1.5, sz * uDpr * persp * 2.4);
  float fog = clamp(1.25 - (-v.z - uFog.x) * uFog.y, uFog.z, 1.);
  vCol = col; vA = a * fog; }
`;

// Quality steps, from the finest to the lightest: pixel density, then the number of particles.
const LEVELS = [
  { res: 1, dens: 1 }, { res: 0.85, dens: 1 }, { res: 0.85, dens: 0.75 },
  { res: 0.7, dens: 0.6 }, { res: 0.6, dens: 0.45 }, { res: 0.5, dens: 0.35 },
];
const FRAME_MS = 1000 / 30; // an even pace: fewer images look like stutter, not calm
const CALM_FRAME_MS = 1000 / 24; // nothing for a minute: the scene dozes, still smooth
const CALM_AFTER_MS = 60_000;

function glKit(gl: WebGLRenderingContext): GlKit {
  const progs: WebGLProgram[] = [];
  const bufs: WebGLBuffer[] = [];
  let cur: GlProgram | null = null;
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type);
    if (!s) throw new Error("shader");
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error("scene shader: " + log);
    }
    return s;
  };
  const program = (vs: string, fs: string): GlProgram => {
    const v = compile(gl.VERTEX_SHADER, vs);
    const f = compile(gl.FRAGMENT_SHADER, fs);
    const p = gl.createProgram();
    if (!p) throw new Error("program");
    progs.push(p);
    gl.attachShader(p, v);
    gl.attachShader(p, f);
    gl.linkProgram(p);
    gl.detachShader(p, v);
    gl.detachShader(p, f);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("scene link: " + gl.getProgramInfoLog(p));
    const u: GlProgram["u"] = {};
    const a: GlProgram["a"] = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
      const info = gl.getActiveUniform(p, i);
      if (!info) continue;
      const k = info.name.replace(/\[0\]$/, "");
      u[k] = gl.getUniformLocation(p, k);
    }
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) || 0; i < n; i++) {
      const info = gl.getActiveAttrib(p, i);
      if (info) a[info.name] = gl.getAttribLocation(p, info.name);
    }
    return { p, u, a };
  };
  const buffer = (data: Float32Array) => {
    const b = gl.createBuffer();
    if (!b) throw new Error("buffer");
    bufs.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  };
  const mesh = (attrs: GlAttr[], n: number): GlMesh => ({ attrs, n, mode: gl.POINTS });
  const use = (P: GlProgram) => {
    if (cur !== P) {
      gl.useProgram(P.p);
      cur = P;
    }
    return P.u;
  };
  const draw = (P: GlProgram, m: GlMesh, first = 0, count?: number) => {
    use(P);
    for (const [name, buf, size, stride, offset] of m.attrs) {
      const loc = P.a[name];
      if (loc === undefined || loc < 0) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride ?? 0, offset ?? 0);
    }
    const c = count === undefined ? m.n - first : count;
    if (c > 0) gl.drawArrays(m.mode, first, c);
    for (const [name] of m.attrs) {
      const loc = P.a[name];
      if (loc !== undefined && loc >= 0) gl.disableVertexAttribArray(loc);
    }
  };
  const dispose = () => {
    if (!gl.isContextLost()) {
      gl.useProgram(null);
      progs.forEach((p) => gl.deleteProgram(p));
      bufs.forEach((b) => gl.deleteBuffer(b));
    }
    progs.length = 0;
    bufs.length = 0;
    cur = null;
  };
  return { program, buffer, mesh, use, draw, dispose };
}

function camera() {
  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  return {
    proj,
    view,
    perspective(fov: number, asp: number, n: number, f: number) {
      const t = 1 / Math.tan(fov / 2);
      proj.fill(0);
      proj[0] = t / asp;
      proj[5] = t;
      proj[10] = (f + n) / (n - f);
      proj[11] = -1;
      proj[14] = (2 * f * n) / (n - f);
    },
    lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number) {
      let zx = ex - tx, zy = ey - ty, zz = ez - tz;
      let l = Math.hypot(zx, zy, zz);
      zx /= l; zy /= l; zz /= l;
      let xx = zz, xz = -zx;
      l = Math.hypot(xx, xz) || 1;
      xx /= l; xz /= l;
      const yx = zy * xz, yy = zz * xx - zx * xz, yz = -zy * xx;
      view.set([xx, yx, zx, 0, 0, yy, zy, 0, xz, yz, zz, 0,
        -(xx * ex + xz * ez), -(yx * ex + yy * ey + yz * ez), -(zx * ex + zy * ey + zz * ez), 1]);
    },
  };
}

// Too slow for 1.5 s windows → one step lighter; fast for 4 windows → one step finer, but a step
// left right after coming back becomes a floor: the quality never goes back and forth.
function governor(start: number) {
  let level = start, acc = 0, frames = 0, fast = 0, warm = true, floor = start, win = 0, lastDown = -99; // never finer than it starts
  return {
    get level() { return level; },
    // ms: the time between two images; target: the time wanted between them.
    sample(ms: number, target: number) {
      acc += ms / target;
      frames++;
      if (acc * FRAME_MS < 1500) return false;
      const avg = (acc / frames) * FRAME_MS;
      acc = 0;
      frames = 0;
      win++;
      if (warm) {
        warm = false;
        return false;
      }
      if (avg > FRAME_MS * 1.4 && level < LEVELS.length - 1) {
        if (win - lastDown <= 3) floor = level + 1;
        level++;
        fast = 0;
        return true;
      }
      if (avg < FRAME_MS * 1.1) {
        if (++fast >= 4 && level > floor) {
          level--;
          lastDown = win;
          fast = 0;
          return true;
        }
      } else fast = 0;
      return false;
    },
  };
}

const unit = (c: [number, number, number]) => new Float32Array([c[0] / 255, c[1] / 255, c[2] / 255]);

/** Where the scene runs: the page's canvas, or a worker's (OffscreenCanvas, see sceneWorker.ts). */
export interface SceneEnv {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  phone: boolean; // a phone's screen: a little lighter from the start
  dpr: number; // the screen's devicePixelRatio
  width: number; // its size on the page, CSS px
  height: number;
  /** 🔋 Saving the battery (lib/lite.ts): 20 images a second, lighter from the start. */
  lite?: boolean;
}

/** Its colours, as numbers (they cross to the worker). */
export type SceneColors = Pick<ScenePalette, "a" | "b" | "hi" | "light">;

// Images: requestAnimationFrame (on the page, and in a worker with an OffscreenCanvas), else a timer.
const nextFrame = (cb: (now: number) => void): number =>
  typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : (setTimeout(() => cb(performance.now()), 16) as unknown as number);
const cancelFrame = (h: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(h) : clearTimeout(h));

/** Starts a scene on this canvas; null when there is no WebGL (then nothing shows). */
export function startScene(env: SceneEnv, id: SceneId, palette: SceneColors, still: boolean, sky: SkyChoice = { fig: null, k: 1 }): SceneHandle | null {
  const { canvas, phone } = env;
  const def = SCENES[id];
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" }) as WebGLRenderingContext | null;
  if (!def || !gl) return null;
  const dprCap = phone ? 1 : 1.75; // soft points: a phone's full density adds pixels, not beauty
  const gov = governor(env.lite ? 4 : phone ? 2 : 0); // on a phone: a little lighter from the start (pixels, particles); saving the battery: lighter still
  let colors = { a: unit(palette.a), b: unit(palette.b), hi: unit(palette.hi) };
  let light = palette.light;
  let K: GlKit = glKit(gl);
  let scene: SceneInstance | null = null;
  let seed = def.seed;
  const cam = camera();
  const S: SceneRuntime = {
    gl, K, G: { COMMON, FRAG_PT }, M: cam,
    rnd: () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    t: 0, dt: 0, W: 1, H: 1, dpr: 1, density: 1, ink: 0,
    count: (n) => Math.max(1, Math.round(n * S.density)),
    common(P, fog) {
      const u = S.K.use(P);
      if (u.uProj) gl.uniformMatrix4fv(u.uProj, false, cam.proj);
      if (u.uView) gl.uniformMatrix4fv(u.uView, false, cam.view);
      if (u.uT) gl.uniform1f(u.uT, S.t);
      if (u.uDpr) gl.uniform1f(u.uDpr, S.dpr);
      if (u.uA) gl.uniform3fv(u.uA, colors.a);
      if (u.uB) gl.uniform3fv(u.uB, colors.b);
      if (u.uHi) gl.uniform3fv(u.uHi, colors.hi);
      if (u.uFog) gl.uniform3fv(u.uFog, fog);
      return u;
    },
    blendPoints() {
      gl.enable(gl.BLEND);
      // Dark: light adds up. Light: the same colours (darker) also cover what is under them, as ink.
      if (light) gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
      else gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    },
    bgParams: (o) => o,
    sky,
  };

  // Its size on the page: told when it changes (never read at each image).
  let cssW = Math.max(1, env.width), cssH = Math.max(1, env.height);
  const size = () => {
    const L = LEVELS[gov.level];
    const dpr = Math.min(env.dpr || 1, dprCap) * L.res;
    const w = Math.max(2, Math.round(cssW * dpr)), h = Math.max(2, Math.round(cssH * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    S.W = cssW;
    S.H = cssH;
    S.dpr = w / cssW;
    S.density = L.dens;
  };
  const build = () => {
    seed = def.seed;
    size();
    scene = def.create(S);
    scene.build();
  };
  const render = () => {
    if (!scene || gl.isContextLost()) return;
    size();
    scene.update();
    // Cleared to nothing; then colour only, alpha kept at zero: on the page, light simply adds up.
    // In light, its alpha too: the page shows it as ink.
    gl.colorMask(true, true, true, true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, light);
    scene.draw();
  };

  let raf = 0, last = 0, running = true, visible = true, lastEvent = performance.now();
  const frame = (now: number) => {
    raf = 0;
    if (!running || !visible) return;
    const target = env.lite ? (now - lastEvent > CALM_AFTER_MS ? 1000 / 15 : 1000 / 20) : now - lastEvent > CALM_AFTER_MS ? CALM_FRAME_MS : FRAME_MS;
    const step = last ? now - last : target;
    if (step < target - 2) {
      raf = nextFrame(frame); // at its own steady pace
      return;
    }
    last = now;
    S.dt = Math.min(0.06, step / 1000);
    S.t += S.dt;
    gov.sample(step, target);
    render();
    schedule();
  };
  const schedule = () => {
    if (!raf && running && visible && !still) raf = nextFrame(frame);
  };
  const stop = () => {
    if (raf) cancelFrame(raf);
    raf = 0;
  };
  const onLost = (e: Event) => {
    e.preventDefault(); // let it come back
    stop();
    scene = null;
  };
  const onRestored = () => {
    K = glKit(gl);
    S.K = K;
    try {
      build();
      if (still) render();
      else schedule();
    } catch {
      scene = null;
    }
  };

  try {
    build();
  } catch (e) {
    console.warn("Scène vivante indisponible sur ce téléphone :", e);
    K.dispose();
    return null;
  }
  if (still) {
    S.t = 7; // a still moment of it
    render();
  } else schedule();
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);

  return {
    on(type, d) {
      lastEvent = performance.now();
      if (!still && scene?.on) scene.on(type, d);
    },
    setPalette(p) {
      colors = { a: unit(p.a), b: unit(p.b), hi: unit(p.hi) };
      light = p.light;
      if (still) render();
    },
    resize(width, height) {
      cssW = Math.max(1, width);
      cssH = Math.max(1, height);
      if (still) render();
    },
    setVisible(on) {
      visible = on;
      if (on) {
        last = 0;
        schedule();
      } else stop();
    },
    destroy() {
      running = false;
      stop();
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      K.dispose();
      gl.getExtension("WEBGL_lose_context")?.loseContext(); // give the GPU its memory back now
    },
  };
}
