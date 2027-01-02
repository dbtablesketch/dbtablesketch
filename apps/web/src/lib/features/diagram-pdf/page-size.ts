// The page a diagram's PDF has (EX-15.4). The export dialog says it before anything is written, so
// nothing here imports the writer.
import type { PagePlacement } from "./draw-page.ts";

/** `fit` is a page of the diagram's own size. */
export type DiagramPageSize = "fit" | "a4" | "a3";

/** Points to a pixel of the canvas at 100%: 72 and 96 to an inch. */
export const naturalScale = 0.75;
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

/** The page for a drawing of this size, and where on it the drawing goes: never above 100%. */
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
      naturalScale,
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
