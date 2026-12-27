// Reads the SVG of the image export (`diagramSvg`) into its elements, for the PDF (EX-15). It knows
// only what that renderer writes and throws on anything else, so an element or attribute that is new
// there fails a test instead of missing from the PDF.

/** Every element the renderer writes, with its attributes; `data-` attributes may be on any. */
export const knownAttributes: Readonly<Record<string, readonly string[]>> = {
  svg: ["xmlns", "width", "height", "viewBox"],
  defs: [],
  style: [],
  filter: ["id", "x", "y", "width", "height", "color-interpolation-filters"],
  feGaussianBlur: ["in", "stdDeviation"],
  feOffset: ["dy", "result"],
  feMorphology: ["in", "operator", "radius"],
  feFlood: ["flood-color", "flood-opacity"],
  feComposite: ["in2", "operator", "result"],
  feMerge: [],
  feMergeNode: ["in"],
  pattern: ["id", "patternUnits", "x", "y", "width", "height"],
  clipPath: ["id"],
  g: [
    "transform",
    "clip-path",
    "opacity",
    "color",
    "fill",
    "fill-opacity",
    "stroke",
    "stroke-opacity",
    "stroke-width",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-dasharray",
  ],
  rect: [
    "x",
    "y",
    "width",
    "height",
    "rx",
    "ry",
    "fill",
    "fill-opacity",
    "stroke",
    "transform",
    "filter",
  ],
  circle: ["cx", "cy", "r", "fill", "stroke", "stroke-opacity", "stroke-width"],
  path: [
    "d",
    "fill",
    "fill-opacity",
    "fill-rule",
    "stroke",
    "stroke-opacity",
    "stroke-width",
    "stroke-dashoffset",
  ],
  text: [
    "class",
    "x",
    "y",
    "font-size",
    "font-weight",
    "font-style",
    "text-anchor",
    "fill",
    "fill-opacity",
  ],
  tspan: ["fill"],
};

const elementsWithText = new Set(["style", "text", "tspan"]);

export type DrawingElement = {
  name: string;
  attributes: ReadonlyMap<string, string>;
  children: DrawingElement[];
  /** Its own characters, which the renderer writes before any child. */
  text: string;
};

export type Drawing = {
  /** The part of the diagram that is drawn, in diagram units. */
  viewBox: { left: number; top: number; width: number; height: number };
  root: DrawingElement;
};

/** What is between a tag's angle brackets: a closed name, or a name, its attributes and the end. */
const tagPattern = /^(?:\/([A-Za-z]+)|([A-Za-z]+)((?: [A-Za-z0-9-]+="[^"]*")*)(\/?))$/;

/** One tag without its brackets, or the characters up to the next one. */
type Markup = { tag: string; end: number } | { characters: string; end: number };

/** The markup at a position. The renderer escapes angle brackets, so the next `>` ends a tag. */
function markupAt(svg: string, position: number): Markup {
  if (svg[position] !== "<") {
    const nextTag = svg.indexOf("<", position);
    const end = nextTag === -1 ? svg.length : nextTag;
    return { characters: svg.slice(position, end), end };
  }
  const tagEnd = svg.indexOf(">", position);
  if (tagEnd === -1) {
    throw new Error(`The drawing cannot be read at character ${position}`);
  }
  return { tag: svg.slice(position + 1, tagEnd), end: tagEnd + 1 };
}

function unescapeXml(text: string): string {
  return text
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

function readAttributes(elementName: string, markup: string): Map<string, string> {
  const known = knownAttributes[elementName];
  if (known === undefined) {
    throw new Error(`The PDF cannot draw the element ${elementName}`);
  }
  const attributes = new Map<string, string>();
  for (const [, name = "", value = ""] of markup.matchAll(/ ([A-Za-z0-9-]+)="([^"]*)"/g)) {
    if (!known.includes(name) && !name.startsWith("data-")) {
      throw new Error(`The PDF cannot draw the attribute ${name} of ${elementName}`);
    }
    attributes.set(name, unescapeXml(value));
  }
  return attributes;
}

export function numberOf(element: DrawingElement, attributeName: string, fallback = 0): number {
  const text = element.attributes.get(attributeName);
  if (text === undefined) {
    return fallback;
  }
  const value = Number(text);
  if (text === "" || !Number.isFinite(value)) {
    throw new Error(`${attributeName}="${text}" of ${element.name} is not a number`);
  }
  return value;
}

export function readDrawing(svg: string): Drawing {
  const open: DrawingElement[] = [];
  let root: DrawingElement | undefined;
  let position = 0;
  while (position < svg.length) {
    const markup = markupAt(svg, position);
    const parent = open.at(-1);
    if ("characters" in markup) {
      const { characters } = markup;
      if (
        parent === undefined ||
        !elementsWithText.has(parent.name) ||
        parent.children.length > 0
      ) {
        throw new Error(`The drawing has characters outside a text: ${characters}`);
      }
      parent.text += unescapeXml(characters);
      position = markup.end;
      continue;
    }
    const match = tagPattern.exec(markup.tag);
    if (match === null) {
      throw new Error(`The drawing cannot be read at character ${position}`);
    }
    position = markup.end;
    const [, closedName, openedName = "", attributeMarkup = "", selfClosing] = match;
    if (closedName !== undefined) {
      if (parent?.name !== closedName) {
        throw new Error(`${closedName} is closed but not open in the drawing`);
      }
      open.pop();
    } else {
      const element: DrawingElement = {
        name: openedName,
        attributes: readAttributes(openedName, attributeMarkup),
        children: [],
        text: "",
      };
      if (parent !== undefined) {
        parent.children.push(element);
      } else if (root === undefined) {
        root = element;
      } else {
        throw new Error("The drawing has a second root element");
      }
      if (selfClosing !== "/") {
        open.push(element);
      }
    }
  }
  if (root?.name !== "svg" || open.length > 0) {
    throw new Error("The drawing is not a whole SVG");
  }
  const box = (root.attributes.get("viewBox") ?? "").split(" ").map(Number);
  const [left, top, width, height] = box;
  if (
    left === undefined ||
    top === undefined ||
    width === undefined ||
    height === undefined ||
    !box.every(Number.isFinite)
  ) {
    throw new Error("The drawing has no view box");
  }
  return { viewBox: { left, top, width, height }, root };
}
