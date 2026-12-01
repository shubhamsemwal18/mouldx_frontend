/**
 * Client-side editing for listing photos: square crop, blurred regions and
 * compression, done on <canvas> before the file is uploaded to S3.
 *
 * All geometry is stored as fractions (0–1) of the source image. The same
 * edits therefore render identically on the downscaled working copy used for
 * previews and on the full-resolution original used for the upload, and the
 * preview the owner approves is exactly what gets published.
 */

/** A rectangle in fractions of the source image's width and height. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BlurRegion extends Rect {
  id: string;
}

export interface ImageEdits {
  /** Square in source pixels, so `width * sourceWidth === height * sourceHeight`. */
  crop: Rect;
  blurs: BlurRegion[];
}

/** A decoded, downscaled copy of a picked file, used for every on-screen view. */
export interface WorkingCopy {
  url: string;
  /** Dimensions of the original file, after EXIF orientation. */
  width: number;
  height: number;
}

/** Side of the uploaded square; larger crops are scaled down to it. */
export const OUTPUT_SIZE = 1600;
/** Crops of small or deeply zoomed photos are scaled up to at least this. */
const MIN_OUTPUT_SIZE = 800;
const OUTPUT_QUALITY = 0.85;

/** Longest side of the in-memory working copy (keeps 48MP photos off the heap). */
const WORKING_MAX_SIDE = 2560;
const WORKING_QUALITY = 0.92;

export const PREVIEW_SIZE = 1080;

/** How far the crop can zoom in, whatever the photo's resolution. */
export const MAX_CROP_ZOOM = 4;

/**
 * Blur strength: the visible square is averaged down to this many cells per
 * side and smoothly scaled back up. Averaging discards the detail outright,
 * so a blurred logo or phone number cannot be sharpened back.
 */
const BLUR_CELLS = 36;

/** iOS Safari silently draws nothing on canvases larger than this area. */
const MAX_CANVAS_AREA = 16_777_216;

/* ------------------------------------------------------------------ *
 * Geometry
 * ------------------------------------------------------------------ */

/** The largest centred square — what `object-fit: cover` shows. */
export function defaultCrop(width: number, height: number): Rect {
  const side = Math.min(width, height);
  return {
    x: (width - side) / 2 / width,
    y: (height - side) / 2 / height,
    width: side / width,
    height: side / height,
  };
}

/** Source fractions → fractions of the cropped square. */
export function toCropSpace(rect: Rect, crop: Rect): Rect {
  return {
    x: (rect.x - crop.x) / crop.width,
    y: (rect.y - crop.y) / crop.height,
    width: rect.width / crop.width,
    height: rect.height / crop.height,
  };
}

/** Fractions of the cropped square → source fractions. */
export function fromCropSpace(rect: Rect, crop: Rect): Rect {
  return {
    x: crop.x + rect.x * crop.width,
    y: crop.y + rect.y * crop.height,
    width: rect.width * crop.width,
    height: rect.height * crop.height,
  };
}

let idSequence = 0;
/** Not `crypto.randomUUID`: that is missing on plain-http LAN hosts used for phone testing. */
export const nextEditId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(idSequence++).toString(36)}`;

/* ------------------------------------------------------------------ *
 * Canvas helpers
 * ------------------------------------------------------------------ */

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context2d(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process this image.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

/** iOS keeps canvas memory until GC; zeroing the size frees it immediately. */
export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Draws a source region at a new size, halving at most once per step so that
 * large reductions average every pixel instead of sampling a few (which looks
 * jagged, especially in Safari).
 */
function resample(
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  let current: CanvasImageSource = source;
  let region = { x: sx, y: sy, width: sw, height: sh };
  let previous: HTMLCanvasElement | null = null;

  for (;;) {
    let width = Math.max(targetWidth, Math.round(region.width / 2));
    let height = Math.max(targetHeight, Math.round(region.height / 2));
    if (width * height > MAX_CANVAS_AREA) {
      const scale = Math.sqrt(MAX_CANVAS_AREA / (width * height));
      width = Math.max(targetWidth, Math.floor(width * scale));
      height = Math.max(targetHeight, Math.floor(height * scale));
    }

    const next = createCanvas(width, height);
    context2d(next).drawImage(current, region.x, region.y, region.width, region.height, 0, 0, width, height);
    if (previous) releaseCanvas(previous);

    if (width === targetWidth && height === targetHeight) return next;
    current = previous = next;
    region = { x: 0, y: 0, width, height };
  }
}

/** JPEG has no alpha: without this, transparent PNG areas would turn black. */
function flattenOnWhite(canvas: HTMLCanvasElement) {
  const ctx = context2d(canvas);
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-over";
}

/**
 * A heavily blurred copy of a square canvas: averaged down to a coarse grid,
 * then scaled back up in 2x steps so the result is smooth rather than blocky.
 * Implemented with plain drawImage because `ctx.filter` is unreliable in Safari.
 */
export function blurredCopy(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = canvas;
  const cell = Math.max(2, width / BLUR_CELLS);
  let current = resample(canvas, 0, 0, width, height, Math.max(1, Math.round(width / cell)), Math.max(1, Math.round(height / cell)));

  while (current.width * 2 < width && current.height * 2 < height) {
    const next = createCanvas(current.width * 2, current.height * 2);
    context2d(next).drawImage(current, 0, 0, next.width, next.height);
    releaseCanvas(current);
    current = next;
  }

  const out = createCanvas(width, height);
  context2d(out).drawImage(current, 0, 0, width, height);
  releaseCanvas(current);
  return out;
}

function toBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not save the edited image."))),
      "image/jpeg",
      quality
    );
  });
}

/**
 * Loads an image element. Browsers apply EXIF orientation to <img> and to
 * drawImage, so phone photos come out upright without parsing EXIF here.
 */
function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () =>
      img.naturalWidth && img.naturalHeight ? resolve(img) : reject(new Error("This image is empty."));
    img.onerror = () => reject(new Error("This image could not be opened."));
    img.src = src;
  });
}

/* ------------------------------------------------------------------ *
 * Rendering
 * ------------------------------------------------------------------ */

/**
 * Crops, blurs and flattens `source` into a square of the crop's own size,
 * kept between `minSide` and `maxSide` px.
 */
function renderEdited(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  edits: ImageEdits,
  maxSide: number,
  minSide = 1
): HTMLCanvasElement {
  const { crop } = edits;
  const sx = crop.x * sourceWidth;
  const sy = crop.y * sourceHeight;
  const sw = crop.width * sourceWidth;
  const sh = crop.height * sourceHeight;
  const size = Math.max(1, Math.round(Math.min(maxSide, Math.max(minSide, Math.min(sw, sh)))));

  const canvas = resample(source, sx, sy, sw, sh, size, size);
  flattenOnWhite(canvas);

  if (edits.blurs.length > 0) {
    const blurred = blurredCopy(canvas);
    const ctx = context2d(canvas);
    for (const region of edits.blurs) {
      const r = toCropSpace(region, crop);
      const x0 = Math.max(0, Math.floor(r.x * size));
      const y0 = Math.max(0, Math.floor(r.y * size));
      const x1 = Math.min(size, Math.ceil((r.x + r.width) * size));
      const y1 = Math.min(size, Math.ceil((r.y + r.height) * size));
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      ctx.drawImage(blurred, x0, y0, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    }
    releaseCanvas(blurred);
  }

  return canvas;
}

/** Decodes a picked file once and keeps a bounded-size copy for the UI. */
export async function createWorkingCopy(file: File): Promise<WorkingCopy> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(sourceUrl);
    const { naturalWidth: width, naturalHeight: height } = img;
    const scale = Math.min(1, WORKING_MAX_SIDE / Math.max(width, height));
    const canvas = resample(img, 0, 0, width, height, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
    flattenOnWhite(canvas);
    const blob = await toBlob(canvas, WORKING_QUALITY);
    releaseCanvas(canvas);
    return { url: URL.createObjectURL(blob), width, height };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

/** Renders the edited square from the working copy; returns an object URL. */
export async function renderPreviewUrl(working: WorkingCopy, edits: ImageEdits, size = PREVIEW_SIZE) {
  const img = await loadImage(working.url);
  const canvas = renderEdited(img, img.naturalWidth, img.naturalHeight, edits, size);
  const blob = await toBlob(canvas, 0.9);
  releaseCanvas(canvas);
  return URL.createObjectURL(blob);
}

/** The cropped square and its blurred twin, for the interactive blur tool. */
export async function renderBlurLayers(working: WorkingCopy, crop: Rect, maxSide: number) {
  const img = await loadImage(working.url);
  const base = renderEdited(img, img.naturalWidth, img.naturalHeight, { crop, blurs: [] }, maxSide);
  return { base, blurred: blurredCopy(base) };
}

/* ------------------------------------------------------------------ *
 * Export
 * ------------------------------------------------------------------ */

export interface EditSource {
  file: File;
  edits: ImageEdits;
}

/**
 * Remembers the original and edits behind each exported file, so re-editing
 * starts from the full-quality original instead of re-compressing the export.
 * Entries disappear with the exported File.
 */
const editSources = new WeakMap<File, EditSource>();

export const getEditSource = (file: File) => editSources.get(file);

const toJpegName = (name: string) => `${name.replace(/\.[^./\\]*$/, "") || "photo"}.jpg`;

/**
 * Produces the upload: the original decoded at full resolution, cropped,
 * blurred, sized between MIN_OUTPUT_SIZE and OUTPUT_SIZE and JPEG-compressed. Re-encoding also strips
 * EXIF metadata (including the camera's GPS position) from the public image.
 */
export async function exportEditedImage(file: File, edits: ImageEdits): Promise<File> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const img = await loadImage(sourceUrl);
    const canvas = renderEdited(img, img.naturalWidth, img.naturalHeight, edits, OUTPUT_SIZE, MIN_OUTPUT_SIZE);
    const blob = await toBlob(canvas, OUTPUT_QUALITY);
    releaseCanvas(canvas);
    const exported = new File([blob], toJpegName(file.name), { type: "image/jpeg", lastModified: Date.now() });
    editSources.set(exported, { file, edits });
    return exported;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}
