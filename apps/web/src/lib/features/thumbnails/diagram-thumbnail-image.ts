// The server dashboard's thumbnail (DM-01.6): the whole diagram drawn as the image export draws
// it in the Online docs style (EX-07), as a WebP of at most 640 by 400 pixels that fits the
// server's 256 KiB limit (SV-06.13), or a PNG where the browser writes no WebP. It is drawn in short steps, so the page stays quick (PF-04.1).
import {
  diagramImageSize,
  diagramSvgLayers,
} from "#lib/features/canvas-ui/image-export/diagram-svg.ts";
import type { DrawingSteps } from "#lib/features/canvas-ui/image-export/drawing-limit.ts";
import { rasterizeSvgLayers } from "#lib/features/canvas-ui/image-export/rasterize-image.ts";
import {
  drawingOptionsOf,
  type CanvasLook,
} from "#lib/features/import-export/editor-export-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";

import { thumbnailFormatOfBrowser } from "./thumbnail-format.ts";
import type { ThumbnailDrawing } from "./thumbnail-uploader.ts";

/** The largest thumbnail, in pixels. */
export const thumbnailMaximumWidth = 640;
export const thumbnailMaximumHeight = 400;
/** The largest image the server stores as a thumbnail (SV-06.13). */
export const thumbnailMaximumBytes = 256 * 1024;
/** About how much SVG is painted in one step, in characters. */
const layerTextLength = 100_000;

export type DiagramThumbnailSource = {
  session: CoreSession;
  index: DiagramIndex;
  canvasLook: () => CanvasLook;
  /** Resolves once no save of the whole diagram is on its way. */
  whenSaved: () => Promise<void>;
  /** The server's revision that the session's document is now; null while it has something else. */
  savedRevision: () => number | null;
  steps: DrawingSteps;
};

/** The scale that fits an image of this size at scale 1 into 640 by 400, never larger than 1. */
export function thumbnailScaleOf(width: number, height: number): number {
  const scale = Math.min(thumbnailMaximumWidth / width, thumbnailMaximumHeight / height, 1);
  // Rounded down, so the image's rounded-up pixel size never passes the limit.
  return Math.floor(scale * 10_000) / 10_000;
}

/**
 * The saved diagram as a thumbnail with its revision, or null when there is nothing to draw (an
 * empty diagram keeps the thumbnail it had) or the image is too large to store. "unsaved" when it was
 * changed before it was read: the save of that change asks again. A failed render throws.
 * Everything is read from the session before the first step, so a change made meanwhile is not in it.
 */
export async function renderDiagramThumbnail(
  source: DiagramThumbnailSource,
): Promise<ThumbnailDrawing> {
  const { session, index, steps } = source;
  if (index.entries.size === 0) {
    return null;
  }
  const { mediaType, qualities, sizes } = await thumbnailFormatOfBrowser();
  await source.whenSaved();
  const render = await session.renderInParts();
  // Nothing is waited for in between: the core tells of a change before it answers a later request.
  const revision = source.savedRevision();
  if (revision === null) {
    return "unsaved";
  }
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
  await steps.pause();
  for (const size of sizes) {
    const layers = diagramSvgLayers(
      render,
      { ...options, scale: options.scale * size },
      layerTextLength,
    );
    const image = await rasterizeSvgLayers(layers, steps, {
      mediaType,
      qualities,
      maximumBytes: thumbnailMaximumBytes,
    });
    if (image !== null) {
      return { revision, image };
    }
  }
  return null;
}
