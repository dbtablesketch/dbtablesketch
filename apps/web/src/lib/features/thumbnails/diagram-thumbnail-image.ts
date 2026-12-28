// The server dashboard's thumbnail (DM-01.6): the whole diagram drawn as the image export draws
// it in the Online docs style (EX-07), as a WebP of at most 640 by 400 pixels that fits the
// server's 256 KiB limit (SV-06.13). It is drawn in short steps, so the page stays quick (PF-04.1).
import {
  diagramImageSize,
  diagramSvgLayers,
} from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import { rasterizeSvgLayers } from "#lib/features/canvas-ui/image-export/rasterize-image.ts";
import {
  drawingOptionsOf,
  type CanvasLook,
} from "#lib/features/import-export/editor-export-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";

/** The largest thumbnail, in pixels. */
export const thumbnailMaximumWidth = 640;
export const thumbnailMaximumHeight = 400;
/** The largest image the server stores as a thumbnail (SV-06.13). */
export const thumbnailMaximumBytes = 256 * 1024;
/** The image export's Standard quality first, then a lower one when that is too large. */
const thumbnailQualities = [0.82, 0.6];
/** About how much SVG is painted in one step, in characters. */
const layerTextLength = 100_000;

export type DiagramThumbnailSource = {
  session: CoreSession;
  index: DiagramIndex;
  canvasLook: () => CanvasLook;
  /** Waited for before each step of the drawing. */
  pause: () => Promise<void>;
};

/** The scale that fits an image of this size at scale 1 into 640 by 400, never larger than 1. */
export function thumbnailScaleOf(width: number, height: number): number {
  const scale = Math.min(thumbnailMaximumWidth / width, thumbnailMaximumHeight / height, 1);
  // Rounded down, so the image's rounded-up pixel size never passes the limit.
  return Math.floor(scale * 10_000) / 10_000;
}

/**
 * The diagram as it is now as a WebP thumbnail, or null when there is nothing to draw (an empty
 * diagram keeps the thumbnail it had) or the image is too large to store. A failed render throws.
 * Everything is read from the session before the first step, so a change made meanwhile is not in it.
 */
export async function renderDiagramThumbnail(source: DiagramThumbnailSource): Promise<Blob | null> {
  const { session, index, pause } = source;
  if (index.entries.size === 0) {
    return null;
  }
  const render = await session.renderScope("all");
  const fullSize = diagramImageSize(render, 1);
  if (!fullSize) {
    return null;
  }
  const options = drawingOptionsOf({
    session,
    canvasLook: source.canvasLook(),
    style: "onlineDocs",
    background: "style",
    scale: thumbnailScaleOf(fullSize.width, fullSize.height),
  });
  await pause();
  return rasterizeSvgLayers(diagramSvgLayers(render, options, layerTextLength), pause, {
    mediaType: "image/webp",
    qualities: thumbnailQualities,
    maximumBytes: thumbnailMaximumBytes,
  });
}
