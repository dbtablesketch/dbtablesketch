// WebP, PNG and JPG images (EX-07.1): the renderer's SVG drawn into an `OffscreenCanvas` at the
// image's pixel size, then written in the chosen format by the browser.
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { DiagramSvg } from "./diagram-svg.ts";
import type { DrawingSteps } from "./drawing-limit.ts";

export type RasterMediaType = "image/webp" | "image/png" | "image/jpeg";

const formatLabels: Record<RasterMediaType, string> = {
  "image/webp": editorMessages.exportDialog.formats.webp,
  "image/png": editorMessages.exportDialog.formats.png,
  "image/jpeg": editorMessages.exportDialog.formats.jpg,
};

/**
 * The drawn SVG as a WebP, PNG or JPG file. `quality` is 0 to 1 for WebP and JPG; a
 * `backgroundColor` is painted under the drawing (JPG has no transparency).
 */
export async function rasterizeSvg(
  drawn: DiagramSvg,
  mediaType: RasterMediaType,
  quality: number | undefined,
  backgroundColor: string | null,
): Promise<Blob> {
  // Decoded before the canvas is made, so an SVG that cannot be read costs no canvas.
  const image = await decodeSvg(drawn);
  const { canvas, context } = createCanvas(drawn);
  if (backgroundColor) {
    context.fillStyle = backgroundColor;
    context.fillRect(0, 0, drawn.width, drawn.height);
  }
  context.drawImage(image, 0, 0, drawn.width, drawn.height);
  return writeFile(canvas, mediaType, quality);
}

/** The file that layers are written as. */
export type ImageFileSettings = {
  mediaType: RasterMediaType;
  /** Tried in turn until the file is small enough; undefined for a format without one. */
  qualities: readonly (number | undefined)[];
  maximumBytes: number;
};

/** What `image-writer-worker.ts` is sent. */
export type ImageToWrite = ImageFileSettings & { picture: ImageBitmap };

/**
 * How many rows of the page's color and grid are painted in one step. The grid's patterns cover every
 * pixel, which took about 280 ms in one go for an image of 2089 by 4096 pixels.
 */
const pageBandHeight = 128;

/**
 * SVGs of one size painted over each other (`diagramSvgLayers`), as a file. `pause` is waited for
 * before each step and the file is written in a worker, so the page stays quick while a large diagram
 * is drawn. Null for no layers, and when no quality makes the file small enough. The worker ends when
 * the picture is given up.
 */
export async function rasterizeSvgLayers(
  layers: Iterable<DiagramSvg>,
  { pause, signal }: DrawingSteps,
  settings: ImageFileSettings,
): Promise<Blob | null> {
  let painting: ReturnType<typeof createCanvas> | null = null;
  for (const layer of layers) {
    const image = await decodeSvg(layer);
    await pause();
    const isPage = painting === null;
    painting ??= createCanvas(layer, { willReadFrequently: true });
    const { width, height } = layer;
    const bandHeight = isPage ? pageBandHeight : height;
    for (let top = 0; top < height; top += bandHeight) {
      const rows = Math.min(bandHeight, height - top);
      painting.context.drawImage(image, 0, top, width, rows, 0, top, width, rows);
      // Reading a pixel makes the browser paint this now, not everything at the end at once.
      painting.context.getImageData(0, 0, 1, 1);
      await pause();
    }
  }
  if (painting === null) {
    return null;
  }
  const picture = painting.canvas.transferToImageBitmap();
  const file = await writeInWorker({ ...settings, picture }, signal);
  return file.size <= settings.maximumBytes ? file : null;
}

async function decodeSvg(drawn: DiagramSvg): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(new Blob([drawn.svg], { type: "image/svg+xml" }));
  try {
    const image = new Image(drawn.width, drawn.height);
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function createCanvas(
  size: { width: number; height: number },
  settings?: CanvasRenderingContext2DSettings,
): { canvas: OffscreenCanvas; context: OffscreenCanvasRenderingContext2D } {
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext("2d", settings);
  if (!context) {
    throw new Error(editorMessages.exportDialog.imageTooLargeToWrite);
  }
  return { canvas, context };
}

async function writeFile(
  canvas: OffscreenCanvas,
  mediaType: RasterMediaType,
  quality: number | undefined,
): Promise<Blob> {
  const blob = await canvas.convertToBlob({ type: mediaType, quality });
  refuseOtherFormat(blob, mediaType);
  return blob;
}

/** Safari writes PNG when asked for WebP. */
function refuseOtherFormat(file: Blob, mediaType: RasterMediaType): void {
  if (file.type !== mediaType) {
    throw new Error(editorMessages.exportDialog.imageFormatNotSupported(formatLabels[mediaType]));
  }
}

async function writeInWorker(imageToWrite: ImageToWrite, signal: AbortSignal): Promise<Blob> {
  const worker = new Worker(new URL("./image-writer-worker.ts", import.meta.url), {
    type: "module",
  });
  try {
    const file = await new Promise<Blob | null>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      worker.onmessage = ({ data }: MessageEvent<Blob | null>) => resolve(data);
      worker.onerror = () => resolve(null);
      worker.postMessage(imageToWrite, [imageToWrite.picture]);
    });
    if (file === null) {
      throw new Error(editorMessages.exportDialog.imageTooLargeToWrite);
    }
    refuseOtherFormat(file, imageToWrite.mediaType);
    return file;
  } finally {
    worker.terminate();
  }
}
