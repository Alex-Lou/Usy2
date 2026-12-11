import { decodeBounded, type DecodedImage } from "./decode";

/**
 * Prepares a photo on the device before upload:
 * - downscales to MAX_DIMENSION and re-encodes as JPEG → a few hundred KB instead
 *   of 3-12 MB (fast on mobile data, fits the 5 MB server limit, and spares the
 *   database where images are stored);
 * - converts formats the server rejects (e.g. iPhone HEIC) whenever the browser
 *   can decode them;
 * - applies the EXIF orientation so photos are never sideways.
 * GIFs are kept untouched (animation). On any failure the original file is
 * returned and the server-side validation has the final word.
 */
const MAX_DIMENSION = 1920;
const QUALITY = 0.82;
const KEEP_IF_SMALLER_THAN = 400 * 1024;
const SERVER_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function compressImage(file: File): Promise<File> {
  if (file.type === "image/gif") return file;
  const serverReady = SERVER_TYPES.includes(file.type);
  if (serverReady && file.size <= KEEP_IF_SMALLER_THAN) return file;

  let decoded: DecodedImage | null = null;
  try {
    decoded = await decodeBounded(file, MAX_DIMENSION); // already at its final size (never the full photo drawn)
    const { width, height } = decoded;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(decoded.image, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob) return file;
    if (serverReady && blob.size >= file.size) return file; // never make it worse

    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    decoded?.release();
  }
}
