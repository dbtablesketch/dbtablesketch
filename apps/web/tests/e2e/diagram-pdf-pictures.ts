// The page of a diagram's PDF as a picture beside the PNG of the same diagram (EX-15.2). A reader
// that is not ours (pdf.js) draws the page in the test's browser, at the PNG's own pixels. The two
// have different fonts, so where either has a text only the average color is compared; every other
// pixel is compared with its neighbor in the other picture.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import type { Browser } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

/** In pixels of the pictures. */
export type PictureArea = { left: number; top: number; right: number; bottom: number };

export type PictureComparison = {
  /** The share of the pixels outside every text that differ, anti-aliased edges left out. */
  differentShare: number;
  /** The share of the picture that is compared pixel by pixel. */
  comparedShare: number;
  /** The most the average color of a line of text differs, in levels of 255. */
  largestTextColorDifference: number;
  /** The two pictures with the texts covered, and where they differ. */
  difference: Buffer;
};

/** Only pages of this address, answered by the test itself, load the reader. */
const readerOrigin = "https://pdf-reader.test";
const readerFolder = join(
  dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")),
  "build",
);
const readerScripts = ["pdf.mjs", "pdf.worker.mjs"];

/** About 5 of 255 levels of brightness, as in the canvas's own comparison. */
const colorTolerance = 0.02;
/** Letters may reach a little out of the box their font says. */
const textPadding = 4;

const picturesFolder = "test-results/pictures";

/** Keeps a picture for a person to look at, which CI does for a day (ci.yml, e2e). */
export function keepPicture(name: string, picture: Buffer): void {
  mkdirSync(picturesFolder, { recursive: true });
  writeFileSync(join(picturesFolder, `${name}.png`), picture);
}

/**
 * Draws the first page of the PDF, `width` pixels wide, and finds where its texts are, and where
 * those of the SVG are when there is one: the PNG of the same diagram has them at the same places.
 */
export async function drawPdfPage(
  browser: Browser,
  pdf: Buffer,
  width: number,
  svg = "",
): Promise<{ picture: Buffer; pdfTexts: PictureArea[]; svgTextLines: PictureArea[] }> {
  const context = await browser.newContext({ deviceScaleFactor: 1 });
  try {
    await context.route(`${readerOrigin}/**`, async (route) => {
      const script = readerScripts.find((name) => route.request().url().endsWith(`/${name}`));
      await route.fulfill(
        script === undefined
          ? { contentType: "text/html", body: "<!doctype html><body style='margin:0'></body>" }
          : {
              contentType: "text/javascript",
              body: readFileSync(join(readerFolder, script), "utf8"),
            },
      );
    });
    const page = await context.newPage();
    await page.goto(`${readerOrigin}/`);
    const drawn = await page.evaluate(
      async ({ base64, pictureWidth, svgText }) => {
        type Area = { left: number; top: number; right: number; bottom: number };
        const load = (address: string) => import(address);
        // With the worker's code on the page the reader needs no worker.
        await load("/pdf.worker.mjs");
        const { getDocument } = (await load("/pdf.mjs")) as typeof import("pdfjs-dist");
        const data = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
        const pdfPage = await (await getDocument({ data }).promise).getPage(1);
        const scale = pictureWidth / pdfPage.getViewport({ scale: 1 }).width;
        const viewport = pdfPage.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = pictureWidth;
        canvas.height = Math.round(viewport.height);
        await pdfPage.render({ canvas, viewport }).promise;

        const pdfTexts: Area[] = [];
        for (const item of (await pdfPage.getTextContent()).items) {
          if ("str" in item && item.str.trim() !== "") {
            const [, , , , x, y] = item.transform as number[];
            const [left = 0, baseline = 0] = viewport.convertToViewportPoint(x!, y!) as number[];
            const height = item.height * scale;
            pdfTexts.push({
              left,
              top: baseline - height,
              right: left + item.width * scale,
              bottom: baseline + height * 0.3,
            });
          }
        }

        const svgTextLines = new Map<string, Area>();
        if (svgText !== "") {
          document.body.innerHTML = svgText;
          const drawing = document.querySelector("svg")!;
          drawing.style.display = "block";
          const pixels = pictureWidth / drawing.getBoundingClientRect().width;
          for (const [position, text] of [...drawing.querySelectorAll("text")].entries()) {
            // What stands between the texts of a table's row or a group's header follows the width
            // of the name before it: a badge, an icon.
            const owner = text.closest("[data-table], [data-group]");
            const box = text.getBoundingClientRect();
            const middle = Math.round((box.top + box.bottom) / 2 / 6);
            const key = owner
              ? `${owner.getAttribute("data-table") ?? owner.getAttribute("data-group")} ${middle}`
              : `text ${position}`;
            const line = svgTextLines.get(key);
            const area = {
              left: box.left * pixels,
              top: box.top * pixels,
              right: box.right * pixels,
              bottom: box.bottom * pixels,
            };
            svgTextLines.set(
              key,
              line
                ? {
                    left: Math.min(line.left, area.left),
                    top: Math.min(line.top, area.top),
                    right: Math.max(line.right, area.right),
                    bottom: Math.max(line.bottom, area.bottom),
                  }
                : area,
            );
          }
        }
        return {
          picture: canvas.toDataURL("image/png").split(",")[1]!,
          pdfTexts,
          svgTextLines: [...svgTextLines.values()],
        };
      },
      { base64: pdf.toString("base64"), pictureWidth: width, svgText: svg },
    );
    return { ...drawn, picture: Buffer.from(drawn.picture, "base64") };
  } finally {
    await context.close();
  }
}

/** The area's whole pixels inside the picture. */
function pixelsOf({ left, top, right, bottom }: PictureArea, { width, height }: PNG): PictureArea {
  return {
    left: Math.max(0, Math.floor(left) - textPadding),
    top: Math.max(0, Math.floor(top) - textPadding),
    right: Math.min(width, Math.ceil(right) + textPadding),
    bottom: Math.min(height, Math.ceil(bottom) + textPadding),
  };
}

function averageColor(picture: PNG, { left, top, right, bottom }: PictureArea): number[] {
  const totals = [0, 0, 0];
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      for (const channel of totals.keys()) {
        totals[channel]! += picture.data[(y * picture.width + x) * 4 + channel]!;
      }
    }
  }
  const pixelCount = Math.max(1, (right - left) * (bottom - top));
  return totals.map((total) => total / pixelCount);
}

/** Compares two pictures of one size; `textAreas` are where either has a text. */
export function comparePictures(
  pngPicture: Buffer,
  pdfPicture: Buffer,
  textAreas: { compared: PictureArea[]; covered: PictureArea[] },
): PictureComparison {
  const png = PNG.sync.read(pngPicture);
  const pdf = PNG.sync.read(pdfPicture);
  const { width, height } = png;
  if (pdf.width !== width || pdf.height !== height) {
    throw new Error(`The PNG is ${width} by ${height}, the PDF ${pdf.width} by ${pdf.height}`);
  }
  let largestTextColorDifference = 0;
  for (const area of textAreas.compared) {
    const pixels = pixelsOf(area, png);
    const pdfColor = averageColor(pdf, pixels);
    for (const [channel, level] of averageColor(png, pixels).entries()) {
      largestTextColorDifference = Math.max(
        largestTextColorDifference,
        Math.abs(level - pdfColor[channel]!),
      );
    }
  }

  const isCovered = new Uint8Array(width * height);
  for (const area of [...textAreas.compared, ...textAreas.covered]) {
    const { left, top, right, bottom } = pixelsOf(area, png);
    for (let y = top; y < bottom; y += 1) {
      isCovered.fill(1, y * width + left, y * width + right);
    }
  }
  let comparedPixels = 0;
  for (const [position, covered] of isCovered.entries()) {
    if (covered === 0) {
      comparedPixels += 1;
      continue;
    }
    for (const picture of [png, pdf]) {
      picture.data.fill(128, position * 4, position * 4 + 3);
    }
  }
  const difference = new PNG({ width, height });
  const differentPixels = pixelmatch(png.data, pdf.data, difference.data, width, height, {
    threshold: colorTolerance,
    includeAA: false,
  });
  return {
    differentShare: differentPixels / comparedPixels,
    comparedShare: comparedPixels / (width * height),
    largestTextColorDifference,
    difference: PNG.sync.write(difference),
  };
}
