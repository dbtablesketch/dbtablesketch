// Draws the image export's SVG on a PDF page (EX-15): its shapes as vector shapes and its texts as
// text (ISO 32000-1, 8 and 9). The page is turned over first, so everything after it is written in
// the diagram's own units with y pointing down, as in the SVG.
import { parseColor } from "../canvas-ui/image-export/image-colors.ts";
import { pdfNumber } from "../docs/pdf/pdf-file.ts";
import type { PdfFonts } from "../docs/pdf/pdf-fonts.ts";
import {
  circleOperators,
  pathOperators,
  rectangleOperators,
  type Rectangle,
} from "./path-operators.ts";
import { shownText, textStyleOf } from "./pdf-text-measurer.ts";
import { numberOf, type Drawing, type DrawingElement } from "./read-drawing.ts";

/** Where the drawing is put on its page, in points from the page's top left corner. */
export type PagePlacement = { pageHeight: number; left: number; top: number; scale: number };

export type DrawnPage = {
  content: string;
  /** The page's `ExtGState` resources: the opacities its shapes are drawn with. */
  graphicsStates: string;
};

/** What an element is painted with; children have their parent's unless they say otherwise. */
type Paint = {
  /** What `currentColor` stands for. */
  color: string;
  fill: string;
  stroke: string;
  fillOpacity: number;
  strokeOpacity: number;
  opacity: number;
  strokeWidth: number;
  strokeCap: number;
  strokeJoin: number;
  strokeDash: string;
};

/** SVG's own starting values (SVG 2, 13). */
const initialPaint: Paint = {
  color: "#000000",
  fill: "#000000",
  stroke: "none",
  fillOpacity: 1,
  strokeOpacity: 1,
  opacity: 1,
  strokeWidth: 1,
  strokeCap: 0,
  strokeJoin: 0,
  strokeDash: "[] 0",
};

/** A color as PDF writes it, with its opacity. */
type Ink = { color: string; opacity: number };

/** One shadow of the shadow filter, as CSS says it. */
type Shadow = Ink & { offsetY: number; blurDeviation: number; spread: number };

/** The operators' own numbering of line caps and joins. */
const strokeCaps: Readonly<Record<string, number>> = { butt: 0, round: 1, square: 2 };
const strokeJoins: Readonly<Record<string, number>> = { miter: 0, round: 1, bevel: 2 };

/** A slanted letter leans 12 degrees, as browsers lean a font that has no italic. */
const italicSlant = 0.2126;

/** For scales, colors and opacities, which two decimals would change. */
function preciseNumber(value: number): string {
  return String(Math.round(value * 1e6) / 1e6);
}

function numberFrom(record: Readonly<Record<string, number>>, name: string): number {
  const found = record[name];
  if (found === undefined) {
    throw new Error(`The PDF cannot draw a line with ${name} ends or corners`);
  }
  return found;
}

function inkOf(color: string, opacity: number): Ink {
  const parsed = parseColor(color);
  if (parsed === null) {
    throw new Error(`The PDF cannot draw the color ${color}`);
  }
  const channels = [parsed.red, parsed.green, parsed.blue];
  return {
    color: channels.map((channel) => pdfChannel(channel)).join(" "),
    opacity: parsed.alpha * opacity,
  };
}

function pdfChannel(channel: number): string {
  return String(Math.round((channel / 255) * 1e4) / 1e4);
}

/** The id in `url(#id)`, or null for anything else. */
function referencedId(value: string | undefined): string | null {
  return /^url\(#(.+)\)$/.exec(value ?? "")?.[1] ?? null;
}

function rectangleOf(element: DrawingElement): Rectangle {
  return {
    x: numberOf(element, "x"),
    y: numberOf(element, "y"),
    width: numberOf(element, "width"),
    height: numberOf(element, "height"),
  };
}

/** The shadows of the filter, the first painted first, read from its steps. */
function shadowsOf(filter: DrawingElement): Shadow[] {
  const shapes: Omit<Shadow, keyof Ink>[] = [];
  const inks: Ink[] = [];
  let blurDeviation = 0;
  let spread = 0;
  for (const step of filter.children) {
    if (step.name === "feMorphology") {
      spread = -numberOf(step, "radius");
    } else if (step.name === "feGaussianBlur") {
      blurDeviation = numberOf(step, "stdDeviation");
    } else if (step.name === "feOffset") {
      shapes.push({ offsetY: numberOf(step, "dy"), blurDeviation, spread });
      spread = 0;
    } else if (step.name === "feFlood") {
      inks.push(
        inkOf(step.attributes.get("flood-color") ?? "#000000", numberOf(step, "flood-opacity", 1)),
      );
    }
  }
  return shapes.map((shape, position) => {
    const ink = inks[position];
    if (ink === undefined) {
      throw new Error("A shadow of the drawing has no color");
    }
    return { ...shape, ...ink };
  });
}

/** The share of a blurred edge's strength left this many deviations outside it. */
const strengthOutside = (deviations: number) => 1 / (1 + Math.exp(1.7 * deviations));

/**
 * A blurred shadow as shapes laid over each other, from the widest: how far each reaches past the
 * shadow's edge, in deviations of the blur, and its share of the shadow's opacity.
 */
const shadowStep = 0.75;
const shadowLayers = [2, 1, 0, -1].map((layer, position, layers) => ({
  reach: layer * shadowStep,
  // The last has all that is left, since what lies further inside is under the card.
  share:
    (position === layers.length - 1 ? 1 : strengthOutside((layer - 0.5) * shadowStep)) -
    strengthOutside((layer + 0.5) * shadowStep),
}));

class PageDrawer {
  #operators: string[] = [];
  /** What the page is set to, by kind of setting, so a setting is written only when it changes. */
  #settings = new Map<string, string>();
  #savedSettings: Map<string, string>[] = [];
  /** The names of the opacities used, by what they set. */
  #graphicsStateNames = new Map<string, string>();
  #fillOpacity = 1;
  #strokeOpacity = 1;
  #savedOpacities: { fill: number; stroke: number }[] = [];
  /** The clip paths, patterns and filters, by their id. */
  #definitions = new Map<string, DrawingElement>();
  #shadows = new Map<string, Shadow[]>();
  #fonts: PdfFonts;

  constructor(fonts: PdfFonts) {
    this.#fonts = fonts;
  }

  drawPage({ viewBox, root }: Drawing, placement: PagePlacement): DrawnPage {
    const { left, top, width, height } = viewBox;
    const { scale } = placement;
    this.#findDefinitions(root);
    this.#write(
      `${preciseNumber(scale)} 0 0 ${preciseNumber(-scale)} ` +
        `${preciseNumber(placement.left - left * scale)} ` +
        `${preciseNumber(placement.pageHeight - placement.top + top * scale)} cm\n`,
    );
    // SVG's limit for pointed corners; PDF's own is 10.
    this.#write("4 M\n");
    this.#clipTo({ x: left, y: top, width, height });
    this.#drawChildren(root, initialPaint);
    const states = [...this.#graphicsStateNames].map(
      ([opacities, name]) => `/${name} << ${opacities} >>`,
    );
    return { content: this.#operators.join(""), graphicsStates: `<< ${states.join(" ")} >>` };
  }

  #findDefinitions(element: DrawingElement): void {
    const id = element.attributes.get("id");
    if (id !== undefined) {
      this.#definitions.set(id, element);
    }
    for (const child of element.children) {
      this.#findDefinitions(child);
    }
  }

  #definitionOf(id: string, name: string): DrawingElement {
    const definition = this.#definitions.get(id);
    if (definition?.name !== name) {
      throw new Error(`The drawing has no ${name} ${id}`);
    }
    return definition;
  }

  #write(operators: string): void {
    this.#operators.push(operators);
  }

  /** Draws with settings of its own, and puts the page back as it was. */
  #inOwnState(draw: () => void): void {
    this.#savedSettings.push(new Map(this.#settings));
    this.#savedOpacities.push({ fill: this.#fillOpacity, stroke: this.#strokeOpacity });
    this.#write("q\n");
    draw();
    this.#write("Q\n");
    this.#settings = this.#savedSettings.pop()!;
    ({ fill: this.#fillOpacity, stroke: this.#strokeOpacity } = this.#savedOpacities.pop()!);
  }

  /** `setting` names what the operator sets; `value` is written before it. */
  #set(setting: string, value: string): void {
    if (this.#settings.get(setting) !== value) {
      this.#settings.set(setting, value);
      this.#write(`${value} ${setting}\n`);
    }
  }

  #setOpacities(fillOpacity: number, strokeOpacity: number): void {
    if (this.#fillOpacity === fillOpacity && this.#strokeOpacity === strokeOpacity) {
      return;
    }
    this.#fillOpacity = fillOpacity;
    this.#strokeOpacity = strokeOpacity;
    const opacities = `/ca ${preciseNumber(fillOpacity)} /CA ${preciseNumber(strokeOpacity)}`;
    let name = this.#graphicsStateNames.get(opacities);
    if (name === undefined) {
      name = `G${this.#graphicsStateNames.size + 1}`;
      this.#graphicsStateNames.set(opacities, name);
    }
    this.#write(`/${name} gs\n`);
  }

  #setFill({ color, opacity }: Ink): void {
    this.#set("rg", color);
    this.#setOpacities(opacity, this.#strokeOpacity);
  }

  #setStroke({ color, opacity }: Ink, paint: Paint): void {
    this.#set("RG", color);
    this.#setOpacities(this.#fillOpacity, opacity);
    this.#set("w", pdfNumber(paint.strokeWidth));
    this.#set("J", String(paint.strokeCap));
    this.#set("j", String(paint.strokeJoin));
    this.#set("d", paint.strokeDash);
  }

  #clipTo(area: Rectangle): void {
    this.#write(`${rectangleOperators(area)}W n\n`);
  }

  #paintOf({ attributes }: DrawingElement, inherited: Paint): Paint {
    const paint = { ...inherited };
    let dashes: string | undefined;
    for (const [name, value] of attributes) {
      switch (name) {
        case "color":
          paint.color = value;
          break;
        case "fill":
          paint.fill = value;
          break;
        case "stroke":
          paint.stroke = value;
          break;
        case "fill-opacity":
          paint.fillOpacity = Number(value);
          break;
        case "stroke-opacity":
          paint.strokeOpacity = Number(value);
          break;
        case "opacity":
          // The renderer fades only texts, which do not overlap: each may be faded by itself.
          paint.opacity *= Number(value);
          break;
        case "stroke-width":
          paint.strokeWidth = Number(value);
          break;
        case "stroke-linecap":
          paint.strokeCap = numberFrom(strokeCaps, value);
          break;
        case "stroke-linejoin":
          paint.strokeJoin = numberFrom(strokeJoins, value);
          break;
        case "stroke-dasharray":
          dashes = value;
          break;
      }
    }
    if (dashes !== undefined) {
      paint.strokeDash = `[${dashes
        .split(/[\s,]+/)
        .map(Number)
        .map(pdfNumber)
        .join(" ")}] 0`;
    }
    const dashStart = attributes.get("stroke-dashoffset");
    if (dashStart !== undefined) {
      paint.strokeDash = paint.strokeDash.replace(/\S+$/, pdfNumber(Number(dashStart)));
    }
    return paint;
  }

  #inkOf(color: string, opacity: number, paint: Paint): Ink | null {
    if (color === "none") {
      return null;
    }
    return inkOf(color === "currentColor" ? paint.color : color, opacity * paint.opacity);
  }

  #drawChildren(element: DrawingElement, paint: Paint): void {
    for (const child of element.children) {
      this.#draw(child, paint);
    }
  }

  #draw(element: DrawingElement, inherited: Paint): void {
    const paint = this.#paintOf(element, inherited);
    const transform = element.attributes.get("transform");
    const clipId = referencedId(element.attributes.get("clip-path"));
    if (transform === undefined && clipId === null) {
      this.#drawContent(element, paint);
      return;
    }
    this.#inOwnState(() => {
      if (transform !== undefined) {
        this.#write(transformOperators(transform));
      }
      if (clipId !== null) {
        const [area, ...others] = this.#definitionOf(clipId, "clipPath").children;
        if (area?.name !== "rect" || others.length > 0) {
          throw new Error("The PDF cuts only at a rectangle");
        }
        this.#clipTo(rectangleOf(area));
      }
      this.#drawContent(element, paint);
    });
  }

  #drawContent(element: DrawingElement, paint: Paint): void {
    switch (element.name) {
      case "defs":
      case "clipPath":
        // Drawn where they are used.
        break;
      case "g":
        this.#drawChildren(element, paint);
        break;
      case "rect":
        this.#drawRectangle(element, paint);
        break;
      case "circle":
        this.#paintShape(
          circleOperators(numberOf(element, "cx"), numberOf(element, "cy"), numberOf(element, "r")),
          paint,
        );
        break;
      case "path":
        this.#paintShape(
          pathOperators(element.attributes.get("d") ?? ""),
          paint,
          element.attributes.get("fill-rule") === "evenodd",
        );
        break;
      case "text":
        this.#drawText(element, paint);
        break;
      default:
        throw new Error(`The PDF cannot draw ${element.name} here`);
    }
  }

  #paintShape(outline: string, paint: Paint, isEvenOdd = false): void {
    const fill = this.#inkOf(paint.fill, paint.fillOpacity, paint);
    const stroke = this.#inkOf(paint.stroke, paint.strokeOpacity, paint);
    // One after the other: a see-through line drawn together with its fill would not show the fill
    // under its inner half (ISO 32000-1, 11.7.4.4), as SVG does.
    if (fill !== null) {
      this.#setFill(fill);
      this.#write(`${outline}${isEvenOdd ? "f*" : "f"}\n`);
    }
    if (stroke !== null) {
      this.#setStroke(stroke, paint);
      this.#write(`${outline}S\n`);
    }
  }

  #drawRectangle(element: DrawingElement, paint: Paint): void {
    const area = rectangleOf(element);
    const patternId = referencedId(paint.fill);
    if (patternId !== null) {
      this.#drawGrid(area, this.#definitionOf(patternId, "pattern"));
      return;
    }
    const radiusX = numberOf(element, "rx");
    const radiusY = numberOf(element, "ry", radiusX);
    const filterId = referencedId(element.attributes.get("filter"));
    if (filterId !== null) {
      this.#drawShadows(area, radiusX, filterId, paint);
    }
    this.#paintShape(rectangleOperators(area, radiusX, radiusY), paint);
  }

  #drawShadows(area: Rectangle, radius: number, filterId: string, paint: Paint): void {
    let shadows = this.#shadows.get(filterId);
    if (shadows === undefined) {
      shadows = shadowsOf(this.#definitionOf(filterId, "filter"));
      this.#shadows.set(filterId, shadows);
    }
    for (const { color, opacity, offsetY, blurDeviation, spread } of shadows) {
      for (const { reach, share } of shadowLayers) {
        const outset = spread + reach * blurDeviation;
        const shape = {
          x: area.x - outset,
          y: area.y - outset + offsetY,
          width: area.width + outset * 2,
          height: area.height + outset * 2,
        };
        if (shape.width > 0 && shape.height > 0) {
          this.#setFill({ color, opacity: opacity * share * paint.opacity });
          this.#write(`${rectangleOperators(shape, Math.max(0, radius + outset))}f\n`);
        }
      }
    }
  }

  /**
   * A grid's pattern without tiles, between which viewers show seams: every line of a direction in
   * one path, and every row of dots as a dashed line of round dashes with next to no length.
   */
  #drawGrid(area: Rectangle, pattern: DrawingElement): void {
    const tile = rectangleOf(pattern);
    /** Where a mark that starts at `offset` in each tile starts, over the area from `start` on. */
    const repeated = (offset: number, step: number, start: number, length: number) => {
      const first = Math.floor((start - offset) / step);
      const count = Math.ceil((start + length - offset) / step) - first;
      return Array.from({ length: count }, (_, position) => offset + (first + position) * step);
    };
    this.#inOwnState(() => {
      this.#clipTo(area);
      for (const mark of pattern.children) {
        const ink = inkOf(mark.attributes.get("fill") ?? "", 1);
        if (mark.name === "circle") {
          const firstX = repeated(tile.x + numberOf(mark, "cx"), tile.width, area.x, area.width)[0];
          // A row whose center lies just past the area still shows half its dots there.
          const rows = repeated(
            tile.y + numberOf(mark, "cy"),
            tile.height,
            area.y,
            area.height + tile.height,
          );
          this.#setStroke(ink, {
            ...initialPaint,
            strokeWidth: numberOf(mark, "r") * 2,
            strokeCap: 1,
            // Not 0: some viewers lengthen that, and the dots would drift.
            strokeDash: `[0.01 ${pdfNumber(tile.width - 0.01)}] 0`,
          });
          const endX = area.x + area.width + tile.width / 2;
          const lines = rows.map(
            (y) =>
              `${pdfNumber(firstX ?? area.x)} ${pdfNumber(y)} m ${pdfNumber(endX)} ${pdfNumber(y)} l\n`,
          );
          this.#write(`${lines.join("")}S\n`);
          continue;
        }
        const box = rectangleOf(mark);
        let lines: Rectangle[];
        if (mark.name === "rect" && box.width === tile.width) {
          lines = repeated(tile.y + box.y, tile.height, area.y, area.height).map((y) => ({
            ...area,
            y,
            height: box.height,
          }));
        } else if (mark.name === "rect" && box.height === tile.height) {
          lines = repeated(tile.x + box.x, tile.width, area.x, area.width).map((x) => ({
            ...area,
            x,
            width: box.width,
          }));
        } else {
          throw new Error("The PDF draws only grids of lines or dots");
        }
        this.#setFill(ink);
        this.#write(`${lines.map((line) => rectangleOperators(line)).join("")}f\n`);
      }
    });
  }

  #drawText(element: DrawingElement, paint: Paint): void {
    const { attributes } = element;
    const font = attributes.get("class");
    if (font !== "mono" && font !== "sans") {
      throw new Error(`The PDF has no font ${font}`);
    }
    const size = numberOf(element, "font-size");
    const style = textStyleOf(font, numberOf(element, "font-weight", 400));
    const parts = [
      { text: element.text, paint },
      ...element.children.map((child) => ({
        text: child.text,
        paint: this.#paintOf(child, paint),
      })),
    ].map((part) => ({
      paint: part.paint,
      runs: this.#fonts.runsOf(style, size, shownText(part.text)),
    }));
    const runs = parts.flatMap((part) => part.runs);
    if (runs.length === 0) {
      return;
    }
    const width = runs.reduce((total, run) => total + run.width, 0);
    const anchorShares: Readonly<Record<string, number>> = { start: 0, middle: 0.5, end: 1 };
    const anchorShare = anchorShares[attributes.get("text-anchor") ?? "start"];
    if (anchorShare === undefined) {
      throw new Error("The PDF cannot place a text by its anchor");
    }
    const left = numberOf(element, "x") - width * anchorShare;
    const slant = attributes.get("font-style") === "italic" ? italicSlant : 0;
    // Letters stand upright again: their y points up.
    this.#write(
      `BT 1 0 ${preciseNumber(slant)} -1 ${pdfNumber(left)} ${pdfNumber(numberOf(element, "y"))} Tm\n`,
    );
    for (const part of parts) {
      const ink = this.#inkOf(part.paint.fill, part.paint.fillOpacity, part.paint);
      if (ink === null) {
        throw new Error("The PDF cannot draw a text without a color");
      }
      this.#setFill(ink);
      for (const { resourceName, codes } of part.runs) {
        this.#set("Tf", `/${resourceName} ${pdfNumber(size)}`);
        this.#write(`<${codes}> Tj\n`);
      }
    }
    this.#write("ET\n");
  }
}

/** SVG's transforms as matrices, in the same order. */
function transformOperators(transform: string): string {
  const calls = [...transform.matchAll(/([a-z]+)\(([^)]*)\)/gi)];
  if (calls.length === 0) {
    throw new Error(`The PDF cannot draw the transform ${transform}`);
  }
  return calls
    .map(([, name = "", values = ""]) => {
      const [first = 0, second = 0, third = 0] = values.split(/[\s,]+/).map(Number);
      const matrix = (...numbers: number[]) => `${numbers.map(preciseNumber).join(" ")} cm\n`;
      switch (name) {
        case "translate":
          return matrix(1, 0, 0, 1, first, second);
        case "scale":
          return matrix(first, 0, 0, first, 0, 0);
        case "rotate": {
          // About the point that follows the angle.
          const cosine = Math.cos((first * Math.PI) / 180);
          const sine = Math.sin((first * Math.PI) / 180);
          return matrix(
            cosine,
            sine,
            -sine,
            cosine,
            second - cosine * second + sine * third,
            third - sine * second - cosine * third,
          );
        }
        default:
          throw new Error(`The PDF cannot draw the transform ${name}`);
      }
    })
    .join("");
}

/** The page's content; every glyph it draws is then in `fonts`, which are written after it. */
export function drawPage(drawing: Drawing, fonts: PdfFonts, placement: PagePlacement): DrawnPage {
  return new PageDrawer(fonts).drawPage(drawing, placement);
}
