import type { SceneId } from "./messageScene";
import type { SkyFigure } from "./sky";

/** A colour as the scenes take it: red, green, blue from 0 to 255. */
export type Rgb = [number, number, number];

/** The scene's colours, from my MemoChat colours (tokens.css --msg-scene-*): my side, theirs, the light. */
export interface ScenePalette {
  a: Rgb;
  b: Rgb;
  hi: Rgb;
  /** MemoChat in light: the scene draws ink over the page instead of light. */
  light: boolean;
  css: (c: Rgb, alpha?: number) => string;
}

/** The « Constellation » scenes' choice: the figure drawn (none: the conversation draws it) and how bright (1: as it was). */
export interface SkyChoice {
  fig: SkyFigure | null;
  k: number;
}

export type SceneEventType = "typing" | "msg" | "react" | "seen" | "reply" | "sleep";

/** Where and who, in the scene's canvas (CSS pixels); k: how strong (a burst of messages stays gentle). */
export interface SceneEventData {
  side?: "me" | "her";
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  on?: boolean;
  k?: number;
}

export interface GlProgram {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
  a: Record<string, number>;
}
export type GlAttr = [name: string, buffer: WebGLBuffer, size: number, stride?: number, offset?: number];
export interface GlMesh {
  attrs: GlAttr[];
  n: number;
  mode: number;
}
export interface GlKit {
  program(vs: string, fs: string): GlProgram;
  buffer(data: Float32Array): WebGLBuffer;
  mesh(attrs: GlAttr[], n: number): GlMesh;
  use(P: GlProgram): GlProgram["u"];
  draw(P: GlProgram, m: GlMesh, first?: number, count?: number): void;
  dispose(): void;
}

/** What a scene gets from the engine (the same shape as the scenes were first written for). */
export interface SceneRuntime {
  gl: WebGLRenderingContext;
  K: GlKit;
  G: { COMMON: string; FRAG_PT: string };
  M: {
    perspective(fov: number, aspect: number, near: number, far: number): void;
    lookAt(ex: number, ey: number, ez: number, tx: number, ty: number, tz: number): void;
  };
  rnd(): number;
  t: number;
  dt: number;
  W: number;
  H: number;
  dpr: number;
  density: number;
  ink: number;
  count(n: number): number;
  common(P: GlProgram, fog: Float32Array): Record<string, WebGLUniformLocation | null>;
  blendPoints(): void;
  bgParams<T>(o: T): T;
  /** For the « Constellation » scenes. */
  sky: SkyChoice;
}

export interface SceneInstance {
  fog: Float32Array;
  build(): void;
  update(): void;
  draw(): void;
  on?(type: SceneEventType, d: SceneEventData): void;
}

export interface SceneDef {
  id: SceneId;
  name: string;
  seed: number;
  thumb(g: CanvasRenderingContext2D, size: number, p: ScenePalette): void;
  create(S: SceneRuntime): SceneInstance;
}
