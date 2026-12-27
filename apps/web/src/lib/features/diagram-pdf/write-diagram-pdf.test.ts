// The diagram's PDF, written and read back with a reader that is not ours (EX-15).
import type { RenderData, TableRender } from "@dbtablesketch/core-protocol";
import { afterEach, describe, expect, test } from "vitest";

import onlineShopFileText from "../../../../tests/design-parity/fixtures/online-shop.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { diagramSvg } from "../canvas-ui/image-export/diagram-svg.ts";
import { printColors } from "../canvas-ui/image-export/image-colors.ts";
import { PdfFonts } from "../docs/pdf/pdf-fonts.ts";
import { readFontFromPackage } from "../docs/pdf/read-font-from-package.ts";
import { readPdf } from "../docs/pdf/read-pdf.ts";
import { drawPage } from "./draw-page.ts";
import { everyKindOfObject } from "./every-kind-of-object.ts";
import { drawnTextStyles, pdfTextMeasurer, shownText } from "./pdf-text-measurer.ts";
import { readDrawing, type DrawingElement } from "./read-drawing.ts";
import { pageLayoutOf, writeDiagramPdf, type DiagramPdfOptions } from "./write-diagram-pdf.ts";

const onlineDocs: DiagramPdfOptions = {
  style: "onlineDocs",
  background: "style",
  notation: "crows_foot",
  gridStyle: "lines",
  colors: printColors,
  pageSize: "fit",
  title: "Online shop",
};

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

async function renderOnlineShop(): Promise<RenderData[]> {
  const session = new CoreSession(startCoreWorker());
  sessions.push(session);
  await session.start("test");
  await session.open(new TextEncoder().encode(onlineShopFileText).buffer as ArrayBuffer);
  return session.renderScope("all");
}

async function write(render: RenderData[], options: DiagramPdfOptions) {
  const written = await writeDiagramPdf(render, options, readFontFromPackage);
  if (written === null) {
    throw new Error("Nothing was drawn");
  }
  return written;
}

/** The text without its spaces, since a reader puts its own between texts. */
const packed = (text: string) => text.replaceAll(/\s/g, "");

/** Whether a page says the name, or the name cut with an ellipsis as the canvas cuts it. */
function showsName(pageText: string, name: string): boolean {
  return (
    pageText.includes(name) ||
    pageText
      .split(" ")
      .some((word) => word.endsWith("…") && word.length > 1 && name.startsWith(word.slice(0, -1)))
  );
}

/** The drawing the PDF is made from, and its fonts. */
async function drawingOf(render: RenderData[], options: DiagramPdfOptions) {
  const fonts = await PdfFonts.load([render, "…,?"], readFontFromPackage, drawnTextStyles);
  const measureText = pdfTextMeasurer(fonts);
  const { svg } = diagramSvg(render, { ...options, scale: 1, measureText })!;
  return { drawing: readDrawing(svg), fonts };
}

function textsOf(element: DrawingElement): string[] {
  const own = element.name === "text" || element.name === "tspan" ? [shownText(element.text)] : [];
  return [...own, ...element.children.flatMap(textsOf)];
}

describe("the diagram's PDF", () => {
  test("EX-15.3 has every table and column name as text in embedded fonts, and no picture", async () => {
    const render = await renderOnlineShop();
    const { file, missingCharacters } = await write(render, onlineDocs);
    expect(file.type).toBe("application/pdf");
    expect(missingCharacters).toEqual([]);

    const pdf = await readPdf(file);
    expect(pdf.title).toBe("Online shop");
    expect(pdf.pages).toHaveLength(1);
    const [page] = pdf.pages;
    const tables = render.filter((object): object is TableRender => object.kind === "table");
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      expect(showsName(page!.text, table.name), table.name).toBe(true);
      for (const column of table.columns) {
        expect(showsName(page!.text, column.name), column.name).toBe(true);
      }
    }
    expect(page!.fonts.length).toBeGreaterThan(0);
    expect(page!.fonts.filter(({ isEmbedded }) => !isEmbedded)).toEqual([]);
    // Pictures are objects of the file, whose descriptions are not compressed.
    expect(await file.text()).not.toMatch(/\/XObject|\/Subtype \/Image|\/Pattern/);
  });

  test.each([
    { name: "Online docs", options: onlineDocs },
    {
      name: "Online docs with labels and dots",
      options: { ...onlineDocs, notation: "labels", gridStyle: "dots", lineLabels: "name" },
    },
    { name: "Print", options: { ...onlineDocs, style: "print", lineLabels: "kind" } },
  ] satisfies { name: string; options: DiagramPdfOptions }[])(
    "EX-15.3 every text of the drawing is in the file: $name",
    async ({ options }) => {
      const { file } = await write(everyKindOfObject, options);
      const { drawing } = await drawingOf(everyKindOfObject, options);
      const { pages } = await readPdf(file);
      const texts = textsOf(drawing.root);
      expect(texts).toContain("users");
      expect(texts).toContain("город");
      expect(packed(pages[0]!.text)).toBe(packed(texts.join("")));
    },
  );

  test("EX-15.3 the fonts are loaded for what is drawn, not for comments", async () => {
    const loadedFonts: string[] = [];
    const written = await writeDiagramPdf(everyKindOfObject, onlineDocs, (fileName) => {
      loadedFonts.push(fileName);
      return readFontFromPackage(fileName);
    });
    expect(written!.missingCharacters).toEqual([]);
    expect(loadedFonts).toContain("ibm-plex-mono-latin-600-normal");
    expect(loadedFonts).toContain("ibm-plex-mono-cyrillic-400-normal");
    expect(loadedFonts).not.toContain("ibm-plex-mono-vietnamese-400-normal");
  });

  test("EX-15.3 a character no font has is drawn as a box and named", async () => {
    const [table] = everyKindOfObject.filter((object) => object.kind === "table");
    const { missingCharacters } = await write([{ ...table!, name: "注文" }], onlineDocs);
    expect(missingCharacters).toEqual(["文", "注"]);
  });

  test("EX-15.3 nothing to draw gives no file", async () => {
    expect(await writeDiagramPdf([], onlineDocs, readFontFromPackage)).toBeNull();
  });
});

describe("drawPage", () => {
  const placement = { pageHeight: 750, left: 0, top: 0, scale: 0.75 };

  /** The page's operators, the last word of each line, counted. */
  async function countsOf(options: DiagramPdfOptions) {
    const { drawing, fonts } = await drawingOf(everyKindOfObject, options);
    const { content, graphicsStates } = drawPage(drawing, fonts, placement);
    const counts: Record<string, number> = {};
    for (const line of content.trimEnd().split("\n")) {
      const operator = line.split(" ").at(-1)!;
      counts[operator] = (counts[operator] ?? 0) + 1;
    }
    return { content, graphicsStates, counts };
  }

  test("EX-15.3 every state that is saved is put back, and no number is broken", async () => {
    const { content, counts } = await countsOf(onlineDocs);
    expect(counts["q"]).toBeGreaterThan(0);
    expect(counts["Q"]).toBe(counts["q"]);
    expect(counts["BT"] ?? counts["Tm"]).toBe(counts["ET"]);
    // Without the texts' glyph codes, whose hexadecimal digits can look like an exponent.
    const withoutCodes = content.replaceAll(/<[0-9a-f]*>/g, "<>");
    expect(withoutCodes).not.toMatch(/NaN|undefined|Infinity|\de[+-]?\d/);
  });

  test("EX-15.2 Print has no shadow and no grid, so far fewer opacities", async () => {
    const withShadows = await countsOf(onlineDocs);
    const print = await countsOf({ ...onlineDocs, style: "print" });
    const statesOf = (graphicsStates: string) => graphicsStates.match(/\/G\d+ /g)?.length ?? 0;
    expect(statesOf(withShadows.graphicsStates)).toBeGreaterThan(statesOf(print.graphicsStates));
    // The shadows are the only black shapes.
    expect(withShadows.content).toContain("\n0 0 0 rg\n");
    expect(print.content).not.toContain("\n0 0 0 rg\n");
  });

  test("EX-15.2 a row of dots is one dashed line that keeps to the grid's step", async () => {
    const { content } = await countsOf({ ...onlineDocs, gridStyle: "dots" });
    expect(content).toContain("[0.01 23.99] 0 d");
    const lines = await countsOf(onlineDocs);
    expect(lines.content).not.toContain("[0.01 23.99] 0 d");
  });
});

describe("pageLayoutOf", () => {
  test("EX-15.4 a page fit to the diagram has its size at 100%", () => {
    expect(pageLayoutOf({ width: 1000, height: 400 }, "fit")).toEqual({
      width: 750,
      height: 300,
      placement: { pageHeight: 300, left: 0, top: 0, scale: 0.75 },
    });
  });

  test("EX-15.4 a diagram larger than 200 inches is made smaller to fit", () => {
    const { width, height } = pageLayoutOf({ width: 50_000, height: 10_000 }, "fit");
    expect(width).toBeCloseTo(14_400);
    expect(height).toBeCloseTo(2880);
  });

  test("EX-15.4 paper stands upright or lies on its side, whichever makes the diagram larger", () => {
    const wide = pageLayoutOf({ width: 2000, height: 1000 }, "a4");
    expect(wide).toMatchObject({ width: 841.89, height: 595.28 });
    const tall = pageLayoutOf({ width: 1000, height: 2000 }, "a3");
    expect(tall).toMatchObject({ width: 841.89, height: 1190.55 });
    const { placement } = wide;
    expect(placement.left).toBeCloseTo(36);
    expect(placement.top).toBeCloseTo((595.28 - 1000 * placement.scale) / 2);
    expect(2000 * placement.scale).toBeCloseTo(841.89 - 72);
  });
});
