// The image format of a thumbnail (DM-01.6): WebP where the browser writes it, else PNG, as in Safari.
import type { RasterMediaType } from "#lib/features/canvas-ui/image-export/rasterize-image.ts";

export type ThumbnailFormat = {
  mediaType: RasterMediaType;
  /** The image export's Standard quality first, then a lower one when that is too large. */
  qualities: readonly (number | undefined)[];
  /** Parts of the full size to draw it at, in turn, until the file is small enough. */
  sizes: readonly number[];
};

const webpFormat: ThumbnailFormat = {
  mediaType: "image/webp",
  qualities: [0.82, 0.6],
  sizes: [1],
};

/**
 * PNG has no quality, so a file that is too large is drawn smaller. At the last size even an image that
 * cannot be packed at all, with 4 bytes for each of its 160 by 100 pixels, is small enough.
 */
const pngFormat: ThumbnailFormat = {
  mediaType: "image/png",
  qualities: [undefined],
  sizes: [1, 0.75, 0.5, 0.25],
};

let canWriteWebp: Promise<boolean> | null = null;

/** The format this browser writes; it is found out once. */
export async function thumbnailFormatOfBrowser(): Promise<ThumbnailFormat> {
  canWriteWebp ??= writesWebp();
  return (await canWriteWebp) ? webpFormat : pngFormat;
}

/** A browser that cannot write the type it is asked for writes PNG instead. */
async function writesWebp(): Promise<boolean> {
  try {
    const canvas = new OffscreenCanvas(1, 1);
    canvas.getContext("2d");
    const file = await canvas.convertToBlob({ type: webpFormat.mediaType });
    return file.type === webpFormat.mediaType;
  } catch {
    return false;
  }
}
