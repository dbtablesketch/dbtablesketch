// Steps of the tests about the thumbnail and the share image (PF-04): drawing them held up or made to
// fail, what the server got, and the same pictures drawn from the exported SVG.
import { expect, type APIRequestContext, type Page, type TestInfo } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

import { downloadBytes, openExportWithFormat } from "../e2e/export-images-pages";

export type PictureName = "thumbnail" | "share-image";
export type SentPicture = { name: PictureName; revision: number; contentType: string };

/**
 * - `draw`: as always.
 * - `hold`: a drawing waits at its first layer until `releasePictures`.
 * - `fail`: a layer cannot be read.
 */
type DrawingMode = "draw" | "hold" | "fail";

type PictureControl = { mode: DrawingMode; stoppedCount: number; release: (() => void)[] };
type ControlledWindow = typeof window & { pictureControl: PictureControl };

/** Lets the test hold the pictures of the pages opened from now on. Only they decode images. */
export async function controlPictures(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const control: PictureControl = { mode: "draw", stoppedCount: 0, release: [] };
    (window as ControlledWindow).pictureControl = control;
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function (this: HTMLImageElement) {
      if (control.mode !== "draw") {
        control.stoppedCount += 1;
      }
      if (control.mode === "fail") {
        throw new Error("The image cannot be read.");
      }
      if (control.mode === "hold") {
        await new Promise<void>((resolve) => control.release.push(resolve));
      }
      return decode.call(this);
    };
  });
}

/** How the drawings go from now on; those that are held stay so. */
export async function setDrawingMode(page: Page, mode: DrawingMode): Promise<void> {
  await page.evaluate((newMode) => {
    const { pictureControl } = window as ControlledWindow;
    pictureControl.mode = newMode;
    pictureControl.stoppedCount = 0;
  }, mode);
}

/** Lets the held drawings go on, and later ones too. */
export async function releasePictures(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { pictureControl } = window as ControlledWindow;
    pictureControl.mode = "draw";
    for (const release of pictureControl.release.splice(0)) {
      release();
    }
  });
}

/** Waits until this many drawings were held, or have failed, since the mode was set. */
export async function expectStoppedPictures(page: Page, count: number): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => (window as ControlledWindow).pictureControl.stoppedCount))
    .toBe(count);
}

/** Every picture of the diagram that the server took from the page, from now on. */
export function recordSentPictures(page: Page, diagramId: string): SentPicture[] {
  const sent: SentPicture[] = [];
  page.on("response", (response) => {
    const request = response.request();
    const { pathname, searchParams } = new URL(request.url());
    const name = pathname.split("/").at(-1);
    if (
      request.method() === "PUT" &&
      response.status() === 204 &&
      pathname.startsWith(`/api/diagrams/${diagramId}/`) &&
      (name === "thumbnail" || name === "share-image")
    ) {
      sent.push({
        name,
        revision: Number(searchParams.get("revision")),
        contentType: request.headers()["content-type"] ?? "",
      });
    }
  });
  return sent;
}

export const revisionsOf = (sent: readonly SentPicture[], name: PictureName) =>
  sent.filter((picture) => picture.name === name).map(({ revision }) => revision);

/** A stored picture as the server answers it. */
export async function storedPicture(request: APIRequestContext, address: string): Promise<Buffer> {
  const answer = await request.get(address);
  expect(answer.status()).toBe(200);
  return answer.body();
}

/** The open diagram as Export writes it: one SVG in the style of the pictures. */
export async function exportedSvg(page: Page): Promise<string> {
  const dialog = await openExportWithFormat(page, "SVG");
  for (const choice of ["Whole diagram", "Online docs", "Transparent"]) {
    await dialog.getByText(choice, { exact: true }).click();
  }
  return (await downloadBytes(page, dialog)).toString("utf8");
}

export type PictureKind = {
  mediaType: "image/webp" | "image/png";
  quality?: number;
  /** The scale of a diagram of this size. */
  scaleOf: (width: number, height: number) => number;
};

const roundedDown = (scale: number, steps: number) => Math.floor(scale * steps) / steps;

/** DM-01.6: at most 640 by 400 pixels, never enlarged. */
export const thumbnailKind: PictureKind = {
  mediaType: "image/webp",
  quality: 0.82,
  scaleOf: (width, height) => roundedDown(Math.min(640 / width, 400 / height, 1), 10_000),
};

/** SH-04.2: 1.25 pixels for each unit, at most 4096 on the longer side. */
export const shareImageKind: PictureKind = {
  mediaType: "image/png",
  scaleOf: (width, height) => roundedDown(Math.min(1.25, 4096 / Math.max(width, height)), 100_000),
};

/** The color of the canvas in the light theme, which an exported SVG leaves out. */
const lightCanvasColor = "#f6f8fc";

/**
 * The picture as it was drawn before it was drawn in steps (PF-04.2): the whole SVG at once, at the
 * picture's size, written in its format.
 */
async function drawnAtOnce(page: Page, svgText: string, kind: PictureKind): Promise<Buffer> {
  const [left, top, width, height] = /viewBox="([^"]+)"/.exec(svgText)![1]!.split(" ").map(Number);
  // An exported SVG has the diagram's size, rounded up.
  const scale = kind.scaleOf(Math.ceil(width!), Math.ceil(height!));
  const size = { width: Math.ceil(width! * scale), height: Math.ceil(height! * scale) };
  const canvas = `<rect x="${left}" y="${top}" width="${width}" height="${height}" fill="${lightCanvasColor}"/>`;
  const svg = svgText
    .replace(/width="\d+" height="\d+"/, `width="${size.width}" height="${size.height}"`)
    .replace("</defs>", `</defs>${canvas}`);
  const base64 = await page.evaluate(
    async ({ text, imageSize, mediaType, quality }) => {
      const image = new Image(imageSize.width, imageSize.height);
      image.src = URL.createObjectURL(new Blob([text], { type: "image/svg+xml" }));
      await image.decode();
      const painting = new OffscreenCanvas(imageSize.width, imageSize.height);
      painting.getContext("2d")!.drawImage(image, 0, 0, imageSize.width, imageSize.height);
      const file = await painting.convertToBlob({ type: mediaType, quality });
      const bytes = new Uint8Array(await file.arrayBuffer());
      return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
    },
    { text: svg, imageSize: size, mediaType: kind.mediaType, quality: kind.quality },
  );
  return Buffer.from(base64, "base64");
}

/** An image file's pixels, read by the browser. */
async function pixelsOf(page: Page, bytes: Buffer, mediaType: string): Promise<PNG> {
  const base64 = await page.evaluate(
    async ({ encoded, type }) => {
      const file = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([file], { type }));
      const painting = new OffscreenCanvas(bitmap.width, bitmap.height);
      painting.getContext("2d")!.drawImage(bitmap, 0, 0);
      const png = new Uint8Array(await (await painting.convertToBlob()).arrayBuffer());
      return btoa(Array.from(png, (byte) => String.fromCharCode(byte)).join(""));
    },
    { encoded: bytes.toString("base64"), type: mediaType },
  );
  return PNG.sync.read(Buffer.from(base64, "base64"));
}

/**
 * How many pixels of a stored picture differ from the exported SVG drawn at once. Both have to have
 * one size. The two pictures and their difference are attached.
 */
export async function countDifferentPixels(
  page: Page,
  testInfo: TestInfo,
  label: string,
  { stored, svgText, kind }: { stored: Buffer; svgText: string; kind: PictureKind },
): Promise<number> {
  const storedPixels = await pixelsOf(page, stored, kind.mediaType);
  const expected = await drawnAtOnce(page, svgText, kind);
  const expectedPixels = await pixelsOf(page, expected, kind.mediaType);
  const { width, height } = expectedPixels;
  expect([storedPixels.width, storedPixels.height], `${label}: size`).toEqual([width, height]);
  const difference = new PNG({ width, height });
  const differentPixels = pixelmatch(
    storedPixels.data,
    expectedPixels.data,
    difference.data,
    width,
    height,
    // WebP rounds colors, so a pixel painted in layers may come out a little different.
    { threshold: kind.mediaType === "image/webp" ? 0.05 : 0.02, includeAA: false },
  );
  if (differentPixels > 0) {
    const images = { stored: storedPixels, expected: expectedPixels, difference };
    for (const [name, image] of Object.entries(images)) {
      await testInfo.attach(`${label}-${name}.png`, {
        body: PNG.sync.write(image),
        contentType: "image/png",
      });
    }
  }
  return differentPixels;
}
