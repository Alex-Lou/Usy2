/**
 * What happens in the conversation, live, for the living scene (SceneLayer): only what the socket
 * brings or what I do now, never the history loading or a catch-up. Nothing listens while the scene
 * is off: emitting then costs nothing.
 */
export type Side = "me" | "her";
export type SceneEvent =
  | { type: "msg"; side: Side; id: number; replyToId: number | null }
  | { type: "typing"; side: Side; on: boolean }
  | { type: "seen"; id: number }
  | { type: "react"; side: Side; id: number }
  | { type: "demo" } // Options: the scene's moments, without a real message
  | { type: "fxdemo" } // Options: the bubbles' effects, on the preview
  | { type: "sparksdemo" }; // Options: the sparks round the bubbles, on the preview

const listeners = new Set<(e: SceneEvent) => void>();

export function emitScene(e: SceneEvent): void {
  listeners.forEach((l) => l(e));
}

export function onScene(listener: (e: SceneEvent) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
