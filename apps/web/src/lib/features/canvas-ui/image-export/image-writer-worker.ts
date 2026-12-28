// Writes a painted image as a file away from the page (DM-01.6, SH-04.2), so packing its pixels never
// holds the page up.
import type { ImageToWrite } from "./rasterize-image.ts";

self.onmessage = async ({ data }: MessageEvent<ImageToWrite>) => {
  try {
    self.postMessage(await writeImage(data));
  } catch {
    self.postMessage(null);
  }
};

/** The first file that is small enough, or the last one written when none is. */
async function writeImage({ picture, mediaType, qualities, maximumBytes }: ImageToWrite) {
  const canvas = new OffscreenCanvas(picture.width, picture.height);
  canvas.getContext("bitmaprenderer")?.transferFromImageBitmap(picture);
  let file: Blob | null = null;
  for (const quality of qualities) {
    file = await canvas.convertToBlob({ type: mediaType, quality });
    if (file.size <= maximumBytes) {
      break;
    }
  }
  return file;
}
