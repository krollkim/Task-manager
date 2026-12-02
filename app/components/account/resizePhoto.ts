// Profile photo → a 256×256 square before it's uploaded (CLAUDE.md Stage 3, decision 5): ~20–40 KB instead
// of a multi-megabyte phone photo, and every avatar in the app gets the same shape. Browser only.

export const PHOTO_SIZE = 256;
/** Originals above this are refused before decoding (a huge image can stall the tab) */
const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const QUALITY = 0.85;
/** Behind transparent PNG areas when the result has to be JPEG (no alpha) — the app's dark surface */
const JPEG_BACKGROUND = '#151b28';

/** A message meant for the user (shown under the photo) */
export class PhotoError extends Error {}

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

async function decode(file: Blob): Promise<Decoded> {
  // createImageBitmap applies the EXIF orientation (imageOrientation 'from-image' is the default), so a
  // phone photo taken upright stays upright
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      // Some browsers can't decode certain files this way — try an <img> before giving up
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => {} };
  } catch {
    throw new PhotoError('That file isn’t an image we can read. Try a JPEG, PNG or WebP.');
  } finally {
    // A decoded image keeps its pixels; the URL is only needed to load it
    URL.revokeObjectURL(url);
  }
}

function canvas2d(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new PhotoError('Your browser couldn’t process that image.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return [canvas, ctx];
}

const toBlob = (canvas: HTMLCanvasElement, type: string): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));

/**
 * The center square of the image, scaled to PHOTO_SIZE, as WebP — or JPEG where the browser can't encode
 * WebP (it then silently returns a PNG, which is checked for).
 */
export async function resizePhoto(file: File): Promise<Blob> {
  if (file.size > MAX_SOURCE_BYTES) throw new PhotoError('That image is too large — pick one under 20 MB.');

  const image = await decode(file);
  try {
    let side = Math.min(image.width, image.height);
    if (!side) throw new PhotoError('That image is empty.');

    // Center crop, then halve in steps until the last scale is at most 2×: one big jump skips pixels
    // (jagged edges, moiré); halving averages them
    let source: CanvasImageSource = image.source;
    let sx = (image.width - side) / 2;
    let sy = (image.height - side) / 2;
    while (side > PHOTO_SIZE * 2) {
      const half = Math.round(side / 2);
      const [step, ctx] = canvas2d(half);
      ctx.drawImage(source, sx, sy, side, side, 0, 0, half, half);
      source = step;
      sx = 0;
      sy = 0;
      side = half;
    }

    const [out, ctx] = canvas2d(PHOTO_SIZE);
    ctx.drawImage(source, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);

    const webp = await toBlob(out, 'image/webp');
    if (webp && webp.type === 'image/webp') return webp;

    const [flat, flatCtx] = canvas2d(PHOTO_SIZE);
    flatCtx.fillStyle = JPEG_BACKGROUND;
    flatCtx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    flatCtx.drawImage(out, 0, 0);
    const jpeg = await toBlob(flat, 'image/jpeg');
    if (!jpeg) throw new PhotoError('Your browser couldn’t process that image.');
    return jpeg;
  } finally {
    image.release();
  }
}
