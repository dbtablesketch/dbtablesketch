// Temporary (#1245, removed once its numbers are in the plan): whether a worker can draw a table with
// its fonts as the page's SVG does.
import { expect, test } from "@playwright/test";

import {
  monoFontStack,
  sansFontStack,
} from "../../src/lib/features/canvas-ui/image-export/svg-text";

test("what a worker can draw, for the log", async ({ page }) => {
  await page.route("**/worker-drawing-probe", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Probe</title>" }),
  );
  await page.goto("/worker-drawing-probe");
  const result = await page.evaluate(
    async ({ sans, mono }) => {
      const rowNames = ["id", "parent_id", "owner_id", "name", "email", "status", "created_at"];
      const svgOf = (scale: number) => {
        const rows = rowNames
          .map(
            (name, row) =>
              `<text x="12" y="${60 + row * 28}" font-size="13" font-family="${mono}">${name}</text><text x="150" y="${60 + row * 28}" font-size="12" font-family="${mono}">varchar(255)</text>`,
          )
          .join("");
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${260 * scale}" height="${260 * scale}" viewBox="0 0 260 260"><rect width="260" height="260" fill="#fff"/><rect x="4.5" y="4.5" width="250" height="250" rx="8" fill="#fafafa" stroke="#999"/><text x="12" y="28" font-size="14" font-weight="600" font-family="${sans}">table_1000</text>${rows}</svg>`;
      };
      // The same with canvas calls, as text, so that the page and a worker run one function.
      const drawSource = `(size, scale, count, sans, mono, rowNames) => {
        const canvas = new OffscreenCanvas(size, size);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        context.scale(scale, scale);
        for (let table = 0; table < count; table++) {
          context.fillStyle = "#fff"; context.fillRect(0, 0, 260, 260);
          context.beginPath(); context.roundRect(4.5, 4.5, 250, 250, 8);
          context.fillStyle = "#fafafa"; context.fill(); context.strokeStyle = "#999"; context.stroke();
          context.fillStyle = "#000"; context.font = "600 14px " + sans; context.fillText("table_1000", 12, 28);
          rowNames.forEach((name, row) => {
            context.font = "400 13px " + mono; context.fillText(name, 12, 60 + row * 28);
            context.font = "400 12px " + mono; context.fillText("varchar(255)", 150, 60 + row * 28);
          });
        }
        return context.getImageData(0, 0, size, size).data;
      }`;
      const widthsSource = `(sans, mono) => {
        const context = new OffscreenCanvas(1, 1).getContext("2d");
        return [sans, mono].flatMap((stack) => [400, 600].flatMap((weight) => [11, 13].flatMap((size) => {
          context.font = weight + " " + size + "px " + stack;
          return ["created_at", "varchar(255)", "Größe 日本 🙂"].map((text) => context.measureText(text).width);
        })));
      }`;
      const workerSource = `self.onmessage = async ({ data }) => {
        const draw = ${drawSource}; const widths = ${widthsSource};
        const answer = { widths: widths(data.sans, data.mono), pictures: [] };
        try { const picture = await createImageBitmap(data.svg); answer.svg = "read, " + picture.width + " wide"; }
        catch (problem) { answer.svg = String(problem); }
        answer.hasImage = typeof Image !== "undefined";
        for (const scale of data.scales) answer.pictures.push(draw(260 * scale, scale, 1, data.sans, data.mono, data.rowNames));
        const startedAt = performance.now();
        draw(260, 1, 2000, data.sans, data.mono, data.rowNames);
        answer.milliseconds = performance.now() - startedAt;
        self.postMessage(answer);
      };`;
      const worker = new Worker(URL.createObjectURL(new Blob([workerSource])));
      const scales = [1, 0.5, 0.1];
      type Answer = {
        widths: number[];
        pictures: Uint8ClampedArray[];
        svg: string;
        hasImage: boolean;
        milliseconds: number;
      };
      const answer = await new Promise<Answer>((resolve, reject) => {
        worker.onmessage = ({ data }: MessageEvent<Answer>) => resolve(data);
        worker.onerror = (event) => reject(new Error(event.message));
        const svg = new Blob([svgOf(1)], { type: "image/svg+xml" });
        worker.postMessage({ sans, mono, svg, scales, rowNames });
      });
      const run = (source: string) => (0, eval)(source);
      const pageWidths = run(widthsSource)(sans, mono) as number[];
      const compare = (first: Uint8ClampedArray, second: Uint8ClampedArray) => {
        let differentPixels = 0;
        let largestDifference = 0;
        for (let pixel = 0; pixel < first.length; pixel += 4) {
          const difference = Math.max(
            ...[0, 1, 2].map((part) => Math.abs(first[pixel + part]! - second[pixel + part]!)),
          );
          largestDifference = Math.max(largestDifference, difference);
          differentPixels += difference > 0 ? 1 : 0;
        }
        return { differentPixels, ofPixels: first.length / 4, largestDifference };
      };
      const comparisons = [];
      for (const [position, scale] of scales.entries()) {
        const size = 260 * scale;
        const image = new Image(size, size);
        image.src = URL.createObjectURL(new Blob([svgOf(scale)], { type: "image/svg+xml" }));
        await image.decode();
        const context = new OffscreenCanvas(size, size).getContext("2d")!;
        context.drawImage(image, 0, 0, size, size);
        const fromSvg = context.getImageData(0, 0, size, size).data;
        const inPage = run(drawSource)(size, scale, 1, sans, mono, rowNames) as Uint8ClampedArray;
        comparisons.push({
          scale,
          workerAgainstPage: compare(answer.pictures[position]!, inPage),
          workerAgainstSvg: compare(answer.pictures[position]!, fromSvg),
        });
      }
      return {
        svgInWorker: answer.svg,
        hasImageInWorker: answer.hasImage,
        largestWidthDifference: Math.max(
          ...answer.widths.map((width, position) => Math.abs(width - pageWidths[position]!)),
        ),
        millisecondsFor2000Tables: Math.round(answer.milliseconds),
        comparisons,
      };
    },
    { sans: sansFontStack.replaceAll('"', "'"), mono: monoFontStack },
  );
  console.log(`A worker's drawing: ${JSON.stringify(result)}`);
  expect(result.comparisons).toHaveLength(3);
});
