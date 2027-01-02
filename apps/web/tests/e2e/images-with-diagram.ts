// Steps of the tests about images that hold the diagram (EX-13): what a file says besides its
// picture, and its pixels, read by readers that are not ours (Node's zlib, pngjs and the browser).
import { constants, inflateSync } from "node:zlib";

import type { Locator, Page } from "@playwright/test";
import { PNG } from "pngjs";

import { pngChunks } from "../../src/lib/features/import-export/diagram-in-image/png-chunks.ts";

export const includeDiagramOption = (dialog: Locator) =>
  dialog.getByRole("checkbox", { name: "Include the diagram", exact: true });

const chunksOf = (png: Buffer) => pngChunks(new Uint8Array(png));

export const chunkTypesOf = (png: Buffer): string[] => chunksOf(png).map(({ type }) => type);

/** What the PNG's `iTXt` chunks with our keyword hold, unpacked. */
export function documentsInPng(png: Buffer): Buffer[] {
  const header = Buffer.from("dbtablesketch\0\u0001\0\0\0", "latin1");
  return chunksOf(png)
    .filter(({ type, data }) => type === "iTXt" && header.equals(data.subarray(0, header.length)))
    .map(({ data }) => inflateSync(data.subarray(header.length)));
}

/** What our elements in the SVG's `<metadata>` hold, unpacked; the browser reads the XML. */
export async function documentsInSvg(page: Page, svgText: string): Promise<Buffer[]> {
  const encodedTexts = await page.evaluate((text) => {
    const svgDocument = new DOMParser().parseFromString(text, "image/svg+xml");
    const elements = svgDocument.getElementsByTagNameNS(
      "https://github.com/shibbirweb/dbtablesketch",
      "diagram",
    );
    return [...elements]
      .filter((element) => element.parentElement?.localName === "metadata")
      .map((element) => element.textContent ?? "");
  }, svgText);
  return encodedTexts.map((encoded) => inflateSync(Buffer.from(encoded, "base64")));
}

/**
 * Every chunk of a PNG that can hold words, and those of an empty picture of the same size: WebKit puts
 * an `eXIf` chunk of its own into each picture it writes.
 */
export async function wordChunksBesideEmpty(page: Page, png: Buffer) {
  const wordTypes = ["iTXt", "tEXt", "zTXt", "eXIf"];
  const wordChunksOf = (picture: Buffer) =>
    chunksOf(picture)
      .filter(({ type }) => wordTypes.includes(type))
      .map(({ type, data }) => `${type} ${Buffer.from(data).toString("hex")}`);
  const { width, height } = pixelsOfPng(png);
  const emptyPicture = await page.evaluate(
    async (size) => {
      const canvas = new OffscreenCanvas(size.width, size.height);
      canvas.getContext("2d");
      const blob = await canvas.convertToBlob({ type: "image/png" });
      return [...new Uint8Array(await blob.arrayBuffer())];
    },
    { width, height },
  );
  return { ofPicture: wordChunksOf(png), ofEmpty: wordChunksOf(Buffer.from(emptyPicture)) };
}

/** The bytes unpacked, as far as they go; null when they are not zlib's. */
function unpacked(bytes: Uint8Array): Buffer | null {
  try {
    const text = inflateSync(bytes, { finishFlush: constants.Z_SYNC_FLUSH });
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

/**
 * Everything a PNG says: its bytes, its pixel data unpacked, and whatever in another chunk can be
 * unpacked, wherever it starts there.
 */
export function everythingInPng(png: Buffer): Buffer {
  const chunks = chunksOf(png);
  const pixelData = chunks.filter(({ type }) => type === "IDAT").map(({ data }) => data);
  const parts: Buffer[] = [png, unpacked(Buffer.concat(pixelData)) ?? Buffer.alloc(0)];
  for (const { type, data } of chunks) {
    for (let start = 0; type !== "IDAT" && start < data.length; start++) {
      parts.push(unpacked(data.subarray(start)) ?? Buffer.alloc(0));
    }
  }
  return Buffer.concat(parts);
}

/** Everything an SVG says: its text, and every long run of base64 in it, decoded and unpacked. */
export function everythingInSvg(svgText: string): Buffer {
  const parts: Buffer[] = [Buffer.from(svgText)];
  for (const [encoded] of svgText.matchAll(/[A-Za-z0-9+/]{24,}=*/g)) {
    const decoded = Buffer.from(encoded, "base64");
    parts.push(decoded, unpacked(decoded) ?? Buffer.alloc(0));
  }
  return Buffer.concat(parts);
}

export const wordsFoundIn = (file: Buffer, words: readonly string[]): string[] =>
  words.filter((word) => file.includes(word));

/** The PNG's size and pixels, read by pngjs, which refuses a wrong checksum. */
export function pixelsOfPng(png: Buffer): { width: number; height: number; data: Buffer } {
  const { width, height, data } = PNG.sync.read(png);
  return { width, height, data };
}

/** The image's pixels as the browser draws it, at its own size. */
export async function pixelsInBrowser(
  page: Page,
  bytes: Buffer,
  mediaType: "image/png" | "image/svg+xml",
): Promise<{ width: number; height: number; data: Buffer }> {
  const drawn = await page.evaluate(
    async ({ encoded, type }) => {
      const file = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([file], { type }));
      await image.decode();
      const { naturalWidth: width, naturalHeight: height } = image;
      const context = new OffscreenCanvas(width, height).getContext("2d")!;
      context.drawImage(image, 0, 0);
      const pixels = new Uint8Array(context.getImageData(0, 0, width, height).data.buffer);
      let binaryText = "";
      for (let start = 0; start < pixels.length; start += 8192) {
        binaryText += String.fromCharCode(...pixels.subarray(start, start + 8192));
      }
      return { width, height, pixels: btoa(binaryText) };
    },
    { encoded: bytes.toString("base64"), type: mediaType },
  );
  const { width, height, pixels } = drawn;
  return { width, height, data: Buffer.from(pixels, "base64") };
}
