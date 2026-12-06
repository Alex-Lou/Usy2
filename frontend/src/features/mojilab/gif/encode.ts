/**
 * (⚗) A GIF89a, written by hand (no library): one palette for the whole animation, made from the
 * sticker's own colours (median cut over pixels sampled in all its frames), so a glow stays a glow;
 * pixels mostly transparent become the transparent colour; LZW as the format asks. Pure functions:
 * run in a worker (gifWorker.ts), or here when a worker cannot be made.
 */

export interface GifInput {
  width: number;
  height: number;
  /** RGBA, one per frame (straight alpha, as a canvas gives). */
  frames: Uint8ClampedArray[];
  /** Hundredths of a second per frame. */
  delay: number;
  /** Below this alpha (0..255) a pixel is transparent; above, it is flattened on {@code matte}. */
  cut?: number;
  /** Where half-transparent pixels are flattened (a glow's edge): the background it will be seen on. */
  matte?: [number, number, number];
}

type RGB = [number, number, number];

/** Up to {@code max} colours that represent the pixels well (median cut). */
function palette(samples: RGB[], max: number): RGB[] {
  if (!samples.length) return [[0, 0, 0]];
  let boxes: RGB[][] = [samples];
  while (boxes.length < max) {
    let best = -1, bestRange = 0, bestChannel = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) {
          if (p[c] < lo) lo = p[c];
          if (p[c] > hi) hi = p[c];
        }
        // Wide boxes with many pixels first.
        const r = (hi - lo) * Math.sqrt(b.length);
        if (r > bestRange) {
          bestRange = r;
          best = i;
          bestChannel = c;
        }
      }
    });
    if (best < 0) break;
    const b = boxes[best].sort((x, y) => x[bestChannel] - y[bestChannel]);
    const mid = b.length >> 1;
    boxes = [...boxes.slice(0, best), b.slice(0, mid), b.slice(mid), ...boxes.slice(best + 1)];
  }
  return boxes.map((b) => {
    const s = [0, 0, 0];
    for (const p of b) for (let c = 0; c < 3; c++) s[c] += p[c];
    return s.map((v) => Math.round(v / b.length)) as RGB;
  });
}

/** Nearest palette colour, kept per 15-bit colour (an animation repeats its colours a lot). */
function nearest(pal: RGB[]) {
  const memo = new Int16Array(32768).fill(-1);
  return (r: number, g: number, b: number): number => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    const known = memo[key];
    if (known >= 0) return known;
    let best = 0, dist = Infinity;
    for (let i = 0; i < pal.length; i++) {
      const dr = pal[i][0] - r, dg = pal[i][1] - g, db = pal[i][2] - b;
      const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < dist) {
        dist = d;
        best = i;
      }
    }
    memo[key] = best;
    return best;
  };
}

class Bytes {
  private buf = new Uint8Array(1 << 16);
  len = 0;
  byte(b: number) {
    if (this.len === this.buf.length) {
      const next = new Uint8Array(this.buf.length * 2);
      next.set(this.buf);
      this.buf = next;
    }
    this.buf[this.len++] = b;
  }
  word(w: number) {
    this.byte(w & 255);
    this.byte((w >> 8) & 255);
  }
  text(s: string) {
    for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i));
  }
  done(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

/** LZW-compressed image data, in sub-blocks of 255 bytes at most. */
function lzw(out: Bytes, pixels: Uint8Array, minCode: number) {
  out.byte(minCode);
  const clear = 1 << minCode, end = clear + 1;
  let size = minCode + 1, next = end + 1;
  let dict = new Map<number, number>();
  let cur = 0, bits = 0;
  const block: number[] = [];
  const flushBlock = () => {
    out.byte(block.length);
    for (const b of block) out.byte(b);
    block.length = 0;
  };
  const emit = (code: number) => {
    cur |= code << bits;
    bits += size;
    while (bits >= 8) {
      block.push(cur & 255);
      if (block.length === 255) flushBlock();
      cur >>>= 8;
      bits -= 8;
    }
  };
  emit(clear);
  let prefix = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
      continue;
    }
    emit(prefix);
    if (next >= 4096) {
      // The table is full: start again (the decoder does the same on « clear »).
      emit(clear);
      dict = new Map();
      size = minCode + 1;
      next = end + 1;
    } else {
      if (next >= 1 << size) size++;
      dict.set(key, next++);
    }
    prefix = k;
  }
  emit(prefix);
  emit(end);
  if (bits > 0) block.push(cur & 255);
  if (block.length) flushBlock();
  out.byte(0);
}

/** The whole GIF, looping forever. */
export function encodeGif({ width, height, frames, delay, cut = 110, matte = [16, 20, 24] }: GifInput): Uint8Array {
  // 1. The palette: 255 colours from pixels sampled across all frames (index 255: transparent).
  const samples: RGB[] = [];
  const step = Math.max(1, Math.floor((width * height * frames.length) / 40000));
  let n = 0;
  for (const f of frames) {
    for (let i = 0; i < f.length; i += 4) {
      if (n++ % step || f[i + 3] < cut) continue;
      const a = f[i + 3] / 255;
      samples.push([f[i] * a + matte[0] * (1 - a), f[i + 1] * a + matte[1] * (1 - a), f[i + 2] * a + matte[2] * (1 - a)].map(Math.round) as RGB);
    }
  }
  const pal = palette(samples, 255);
  while (pal.length < 255) pal.push([0, 0, 0]);
  const T = 255;
  const find = nearest(pal);

  const out = new Bytes();
  out.text("GIF89a");
  out.word(width);
  out.word(height);
  out.byte(0xf7); // global colour table, 8 bits, 256 entries
  out.byte(T);
  out.byte(0);
  for (let i = 0; i < 256; i++) {
    const c = pal[i] ?? [0, 0, 0];
    out.byte(c[0]);
    out.byte(c[1]);
    out.byte(c[2]);
  }
  // Loops forever.
  out.byte(0x21);
  out.byte(0xff);
  out.byte(11);
  out.text("NETSCAPE2.0");
  out.byte(3);
  out.byte(1);
  out.word(0);
  out.byte(0);

  const indices = new Uint8Array(width * height);
  for (const f of frames) {
    for (let p = 0, i = 0; p < indices.length; p++, i += 4) {
      const al = f[i + 3];
      if (al < cut) {
        indices[p] = T;
        continue;
      }
      const a = al / 255;
      indices[p] = find(
        Math.round(f[i] * a + matte[0] * (1 - a)),
        Math.round(f[i + 1] * a + matte[1] * (1 - a)),
        Math.round(f[i + 2] * a + matte[2] * (1 - a)),
      );
    }
    // Graphic control: this frame replaces the last one (disposal 2), transparent index on.
    out.byte(0x21);
    out.byte(0xf9);
    out.byte(4);
    out.byte(0b00001001);
    out.word(delay);
    out.byte(T);
    out.byte(0);
    // The image, the whole canvas.
    out.byte(0x2c);
    out.word(0);
    out.word(0);
    out.word(width);
    out.word(height);
    out.byte(0);
    lzw(out, indices, 8);
  }
  out.byte(0x3b);
  return out.done();
}
