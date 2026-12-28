// The image a README or a pull request shows of a public diagram (SH-04.2): the whole diagram as the
// server holds it, drawn by the image export's PNG writer in the light theme at the Standard scale
// (EX-07). It is drawn in a core session of its own, so unsaved changes are never in it, and it is
// finished even when the editor is left. A large diagram is drawn in short steps, so the page
// stays quick.
import {
  diagramImageSize,
  diagramSvgLayers,
  type DiagramSvg,
  type DiagramSvgOptions,
} from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import type { DrawingSteps } from "#lib/features/canvas-ui/image-export/drawing-limit.ts";
import { waitForIdle } from "#lib/features/canvas-ui/image-export/drawing-pace.ts";
import { lightThemeColors } from "#lib/features/canvas-ui/image-export/image-colors.ts";
import {
  rasterizeSvgLayers,
  type ImageFileSettings,
} from "#lib/features/canvas-ui/image-export/rasterize-image.ts";
import { canvasTextMeasurer } from "#lib/features/canvas-ui/image-export/svg-text.ts";
import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
import type { CanvasLook } from "#lib/features/import-export/editor-export-source.ts";
import type { ServerStorage } from "#lib/storage/server-storage.ts";

import { longestSidesFor, shareImageScale, type FittingImage } from "./share-image-scale.ts";
import { ShareImageSender } from "./share-image-sender.ts";

/** A PNG no larger than the server stores (SH-04.2). */
const fileSettings: ImageFileSettings = {
  mediaType: "image/png",
  qualities: [undefined],
  maximumBytes: 5 * 1024 * 1024,
};
/** About how much SVG is painted in one step, in characters; its pixels are many. */
const layerTextLength = 50_000;
/** What a diagram with nothing in it is drawn as: the empty canvas. */
const emptySize = { width: 640, height: 400 };

export function createShareImageSender(options: {
  storage: ServerStorage;
  diagramId: string;
  canvasLook: () => CanvasLook;
}): ShareImageSender {
  const { storage, diagramId, canvasLook } = options;
  let lastImage: FittingImage | null = null;
  return new ShareImageSender({
    isPublic: () => storage.accessOf(diagramId)?.visibility === "public",
    draw: async (steps) => {
      const saved = await storage.readPublicDocument(diagramId);
      if (saved === null) {
        return null;
      }
      const drawn = await drawShareImage(saved.bytes, canvasLook(), lastImage, steps);
      if (drawn === null) {
        return null;
      }
      lastImage = drawn.fitting;
      return { revision: saved.revision, image: drawn.image };
    },
    upload: (revision, image) => storage.uploadShareImage(diagramId, revision, image),
    waitForIdle,
  });
}

/**
 * The document as a PNG the server stores, with the size that was small enough (null for an empty
 * diagram); null when even a small one is over the server's limit.
 */
async function drawShareImage(
  bytes: ArrayBuffer,
  canvasLook: CanvasLook,
  lastImage: FittingImage | null,
  steps: DrawingSteps,
): Promise<{ image: Blob; fitting: FittingImage | null } | null> {
  const { render, notation, dialect } = await readDrawing(bytes, steps.signal);
  const optionsAt = (scale: number): DiagramSvgOptions => ({
    style: "onlineDocs",
    background: "style",
    scale,
    notation,
    dialect,
    gridStyle: canvasLook.gridStyle,
    lineLabels: canvasLook.lineLabels,
    colors: lightThemeColors,
    measureText: canvasTextMeasurer(),
  });
  await steps.pause();
  const fullSize = diagramImageSize(render, 1);
  if (!fullSize) {
    const image = await rasterizeSvgLayers([emptyCanvas()], steps, fileSettings);
    return image && { image, fitting: null };
  }
  const drawing = { fullSize, objectCount: render.length };
  for (const longestSide of longestSidesFor(drawing, lastImage)) {
    const scale = shareImageScale(fullSize, longestSide);
    const layers = diagramSvgLayers(render, optionsAt(scale), layerTextLength);
    const image = await rasterizeSvgLayers(layers, steps, fileSettings);
    if (image !== null) {
      return { image, fitting: { ...drawing, longestSide } };
    }
  }
  return null;
}

/** What the image is drawn from; the session is closed again before anything is drawn. */
async function readDrawing(bytes: ArrayBuffer, signal: AbortSignal) {
  const session = await startShortSession();
  const closeSession = () => session.close();
  signal.addEventListener("abort", closeSession, { once: true });
  try {
    signal.throwIfAborted();
    await session.open(bytes);
    const render = await session.renderInParts();
    return { render, notation: session.relationshipStyle, dialect: session.dialect };
  } finally {
    signal.removeEventListener("abort", closeSession);
    closeSession();
  }
}

/** Drawn too, so a diagram whose tables were all deleted does not keep showing them. */
function emptyCanvas(): DiagramSvg {
  const { width, height } = emptySize;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${lightThemeColors.background}"/></svg>`;
  return { svg, width, height };
}
