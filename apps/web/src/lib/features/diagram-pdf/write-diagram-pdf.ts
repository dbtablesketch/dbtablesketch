// Writes the diagram as a PDF of one page that looks like the canvas (EX-15): the image export's
// own drawing, laid out with the PDF's fonts and drawn as vector shapes and text. It knows nothing
// of the browser's page, so a worker runs it and a unit test can.
import type { RenderData } from "@dbtablesketch/core-protocol";

import { messages } from "#lib/i18n/en.ts";

import { diagramSvg, type DiagramSvgOptions } from "../canvas-ui/image-export/diagram-svg.ts";
import { PdfFile, pdfNumber, pdfText } from "../docs/pdf/pdf-file.ts";
import { PdfFonts, type LoadFont } from "../docs/pdf/pdf-fonts.ts";
import { drawPage, type PagePlacement } from "./draw-page.ts";
import { drawnTextStyles, pdfTextMeasurer } from "./pdf-text-measurer.ts";
import { readDrawing, type Drawing } from "./read-drawing.ts";

/** `fit` is a page of the diagram's own size (EX-15.4). */
export type DiagramPageSize = "fit" | "a4" | "a3";

export type DiagramPdfOptions = Omit<DiagramSvgOptions, "scale" | "measureText"> & {
  pageSize: DiagramPageSize;
  /** The file's title, which viewers show: the diagram's name. */
  title: string;
};

export type WrittenDiagramPdf = {
  file: Blob;
  /** Characters that no embedded font has, drawn as a box. */
  missingCharacters: readonly string[];
};

/** Points to a pixel of the canvas at 100%: 72 and 96 to an inch. */
const naturalScale = 0.75;
/** 200 inches, the longest side a page may have (ISO 32000-1, Annex C). */
const longestSide = 14_400;
/** Upright, in points. */
const paperSizes = {
  a4: { width: 595.28, height: 841.89 },
  a3: { width: 841.89, height: 1190.55 },
} as const;
/** Half an inch, which every printer can leave free. */
const paperMargin = 36;

export type PageLayout = { width: number; height: number; placement: PagePlacement };

/** The page for a drawing of this size, and where on it the drawing goes. */
export function pageLayoutOf(
  drawing: { width: number; height: number },
  pageSize: DiagramPageSize,
): PageLayout {
  if (pageSize === "fit") {
    const scale = Math.min(naturalScale, longestSide / drawing.width, longestSide / drawing.height);
    const height = drawing.height * scale;
    return {
      width: drawing.width * scale,
      height,
      placement: { pageHeight: height, left: 0, top: 0, scale },
    };
  }
  const upright = paperSizes[pageSize];
  const scaleOn = (paper: { width: number; height: number }) =>
    Math.min(
      (paper.width - paperMargin * 2) / drawing.width,
      (paper.height - paperMargin * 2) / drawing.height,
    );
  const onItsSide = { width: upright.height, height: upright.width };
  const paper = scaleOn(onItsSide) > scaleOn(upright) ? onItsSide : upright;
  const scale = scaleOn(paper);
  return {
    ...paper,
    placement: {
      pageHeight: paper.height,
      left: (paper.width - drawing.width * scale) / 2,
      top: (paper.height - drawing.height * scale) / 2,
      scale,
    },
  };
}

async function writeFile(
  drawing: Drawing,
  fonts: PdfFonts,
  { pageSize, title }: DiagramPdfOptions,
): Promise<Blob> {
  const layout = pageLayoutOf(drawing.viewBox, pageSize);
  const { content, graphicsStates } = drawPage(drawing, fonts, layout.placement);
  const file = new PdfFile();
  const catalog = file.reserve();
  const pageTree = file.reserve();
  const information = file.reserve();
  const page = file.reserve();
  const pageContent = file.reserve();
  await file.writeStream(pageContent, content);
  const fontResources = await fonts.write(file);
  file.write(
    page,
    `<< /Type /Page /Parent ${pageTree} 0 R /Contents ${pageContent} 0 R ` +
      `/MediaBox [0 0 ${pdfNumber(layout.width)} ${pdfNumber(layout.height)}] ` +
      `/Resources << /Font ${fontResources} /ExtGState ${graphicsStates} >> >>`,
  );
  file.write(pageTree, `<< /Type /Pages /Count 1 /Kids [${page} 0 R] >>`);
  file.write(
    catalog,
    `<< /Type /Catalog /Pages ${pageTree} 0 R /ViewerPreferences << /DisplayDocTitle true >> >>`,
  );
  file.write(information, `<< /Title ${pdfText(title)} /Producer (DBTableSketch) >>`);
  return file.finish(catalog, information);
}

/**
 * The texts the drawing may have, so no font is loaded for a comment, which it leaves out. The
 * renderer adds an ellipsis to a cut text and its own words to an empty note.
 */
function drawnTextsOf(render: RenderData[], { lineLabels }: DiagramPdfOptions): unknown[] {
  const texts: unknown[] = ["…", messages.emptyNote];
  for (const object of render) {
    if (object.kind === "table") {
      texts.push(object.name, object.schema_name);
      texts.push(object.columns.map(({ name, type }) => [name, type]));
    } else if (object.kind === "note") {
      texts.push(object.content);
    } else if (object.kind === "group" || lineLabels === "name") {
      texts.push(object.name);
    }
  }
  return texts;
}

/** The scope as a PDF, or null when it holds no table, group or note. */
export async function writeDiagramPdf(
  render: RenderData[],
  options: DiagramPdfOptions,
  loadFont: LoadFont,
): Promise<WrittenDiagramPdf | null> {
  const fonts = await PdfFonts.load(drawnTextsOf(render, options), loadFont, drawnTextStyles);
  const drawn = diagramSvg(render, {
    ...options,
    scale: 1,
    measureText: pdfTextMeasurer(fonts),
  });
  if (drawn === null) {
    return null;
  }
  const file = await writeFile(readDrawing(drawn.svg), fonts, options);
  return { file, missingCharacters: fonts.missingCharacters };
}
