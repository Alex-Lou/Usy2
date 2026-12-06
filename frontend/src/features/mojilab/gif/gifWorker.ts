import { encodeGif, type GifInput } from "./encode";

/** (⚗) The GIF made apart from the screen (the phone keeps answering while it is written). */
self.onmessage = (e: MessageEvent<GifInput>) => {
  try {
    const bytes = encodeGif(e.data);
    (self as unknown as Worker).postMessage({ ok: true, bytes }, [bytes.buffer]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ ok: false, error: String(err) });
  }
};
