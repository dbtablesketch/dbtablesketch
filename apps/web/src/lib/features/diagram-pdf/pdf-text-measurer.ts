// Measures the drawing's text in the PDF's own fonts (EX-15.3), so names are cut, badges placed and
// notes wrapped for the letters that are drawn, not for the fonts of the canvas.
import type { FontKind, TextMeasurer } from "../canvas-ui/image-export/svg-text.ts";
import type { TextStyle } from "../docs/pdf/font-sources.ts";
import type { PdfFonts } from "../docs/pdf/pdf-fonts.ts";
import { tidyText } from "../docs/pdf/text-characters.ts";

/** The styles a diagram is drawn with. */
export const drawnTextStyles = [
  "regular",
  "semibold",
  "mono",
  "monoSemibold",
] as const satisfies readonly TextStyle[];

export function textStyleOf(font: FontKind, weight: number): TextStyle {
  const isSemibold = weight >= 600;
  if (font === "mono") {
    return isSemibold ? "monoSemibold" : "mono";
  }
  return isSemibold ? "semibold" : "regular";
}

/** A text as an SVG viewer shows it: on one line, its spaces in a row as one. */
export function shownText(text: string): string {
  return tidyText(text).replaceAll("\n", " ");
}

export function pdfTextMeasurer(fonts: PdfFonts): TextMeasurer {
  return {
    width: (text, fontSize, font, weight) =>
      fonts.textWidth(textStyleOf(font, weight), fontSize, shownText(text)),
    fontHeight: (fontSize, font, weight) => fonts.fontHeight(textStyleOf(font, weight), fontSize),
  };
}
