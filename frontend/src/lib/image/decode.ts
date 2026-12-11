/**
 * Opens a picked photo (its EXIF orientation applied) and keeps it no larger than `maxSide` on its
 * longer side. A phone's photo opened whole is 48 MB of pixels at 12 Mpx, 200 MB at 50 Mpx: kept
 * for a whole edit (and drawn again at each gesture), it took the app past its memory and the
 * phone restarted it. The full picture is only held the moment it takes to make the smaller one.
 */
export interface DecodedImage {
  image: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

/** The size that fits within `maxSide`, never enlarged. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function decodeBounded(file: Blob, maxSide: number): Promise<DecodedImage> {
  if (typeof createImageBitmap === "function") {
    let full: ImageBitmap | null = null;
    try {
      full = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    } catch {
      /* fall back to <img> decoding */
    }
    if (full) {
      const bmp = full;
      const { width, height } = fitWithin(bmp.width, bmp.height, maxSide);
      if (width === bmp.width && height === bmp.height) return { image: bmp, width, height, release: () => bmp.close() };
      try {
        const small = await createImageBitmap(bmp, { resizeWidth: width, resizeHeight: height, resizeQuality: "high" });
        bmp.close(); // the full picture goes at once
        return { image: small, width, height, release: () => small.close() };
      } catch {
        return { image: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() }; // as before
      }
    }
  }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
  const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight, maxSide);
  if (width === img.naturalWidth && height === img.naturalHeight) {
    return { image: img, width, height, release: () => URL.revokeObjectURL(url) };
  }
  // Drawn once at the smaller size: only that canvas stays.
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { image: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(url);
  img.src = "";
  return { image: canvas, width, height, release: () => { canvas.width = canvas.height = 0; } };
}
