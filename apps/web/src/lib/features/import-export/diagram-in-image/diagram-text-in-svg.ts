// Finds the element that holds the diagram in an SVG of anybody (EX-13.5, EX-13.6). The file is only
// text here: it is walked once from its start to its end, and nothing in it is drawn, run, fetched
// or put in the place of an entity. Another program may have saved the file again, so the element
// may have another prefix, other quotes, and line breaks, comments or CDATA around its text.
import { diagramElementName, diagramElementNamespace } from "./diagram-in-image-format.ts";

const localName = diagramElementName.slice(diagramElementName.indexOf(":") + 1);

const codeOf = (character: string) => character.charCodeAt(0);
const exclamationMark = codeOf("!");
const questionMark = codeOf("?");
const slash = codeOf("/");
const tagEnd = codeOf(">");
const doubleQuote = codeOf('"');
const singleQuote = codeOf("'");
const isWhitespace = (code: number) => code === 32 || (code >= 9 && code <= 13);

const cdataStart = "<![CDATA[";
const cdataEnd = "]]>";

/** The text in our element as it stands in the file, or why there is not one such text. */
export type DiagramTextInSvg =
  { encoded: string } | { encoded: null; reason: "none" | "cut_short" | "several" };

const without = (reason: "none" | "cut_short" | "several") => ({ encoded: null, reason });

export function diagramTextInSvg(svg: string): DiagramTextInSvg {
  /** What our element is called in this file, by the prefixes its namespace was given so far. */
  const diagramNames = new Set<string>();
  let diagramText: string[] | null = null;
  /** How many elements are open around our element while the walk is inside it. */
  let depthOfDiagram: number | null = null;
  let depth = 0;
  let position = 0;
  for (;;) {
    const start = svg.indexOf("<", position);
    if (start === -1) {
      return without("cut_short");
    }
    if (depthOfDiagram !== null) {
      diagramText?.push(svg.slice(position, start));
    }
    const kind = svg.charCodeAt(start + 1);
    if (kind === exclamationMark || kind === questionMark) {
      const end = endOfOtherMarkup(svg, start);
      if (end === null) {
        return without("cut_short");
      }
      if (depthOfDiagram !== null && svg.startsWith(cdataStart, start)) {
        diagramText?.push(svg.slice(start + cdataStart.length, end - cdataEnd.length));
      }
      position = end;
      continue;
    }

    const tag = readTag(svg, start, diagramNames);
    if (tag === null) {
      return without("cut_short");
    }
    position = tag.end;
    if (kind === slash) {
      depth -= 1;
      if (depth === depthOfDiagram) {
        depthOfDiagram = null;
      }
    } else {
      if (depth === 0 && !isSvgName(svg.slice(start + 1, tag.nameEnd))) {
        return without("none");
      }
      const isClosed = svg.charCodeAt(tag.end - 2) === slash;
      if (
        svg.startsWith(localName, tag.nameEnd - localName.length) &&
        diagramNames.has(svg.slice(start + 1, tag.nameEnd))
      ) {
        if (diagramText !== null) {
          return without("several");
        }
        diagramText = [];
        depthOfDiagram = isClosed ? null : depth;
      }
      depth += isClosed ? 0 : 1;
    }
    if (depth <= 0) {
      return diagramText === null ? without("none") : { encoded: diagramText.join("") };
    }
  }
}

const isSvgName = (name: string) => name === "svg" || name.endsWith(":svg");

/**
 * Where the tag's name and the tag end; null when the file ends first. A prefix that the tag gives
 * to our namespace is added to the names.
 */
function readTag(
  svg: string,
  start: number,
  diagramNames: Set<string>,
): { nameEnd: number; end: number } | null {
  let nameEnd: number | null = null;
  let attributeStart = start + 1;
  for (let position = start + 1; position < svg.length; position++) {
    const code = svg.charCodeAt(position);
    if (code === tagEnd) {
      return { nameEnd: nameEnd ?? position, end: position + 1 };
    }
    if (code === doubleQuote || code === singleQuote) {
      const valueEnd = svg.indexOf(svg.charAt(position), position + 1);
      if (valueEnd === -1) {
        return null;
      }
      if (
        valueEnd - position - 1 === diagramElementNamespace.length &&
        svg.startsWith(diagramElementNamespace, position + 1)
      ) {
        const attributeName = svg.slice(attributeStart, position).replace("=", "").trim();
        if (attributeName === "xmlns") {
          diagramNames.add(localName);
        } else if (attributeName.startsWith("xmlns:")) {
          diagramNames.add(`${attributeName.slice("xmlns:".length)}:${localName}`);
        }
      }
      position = valueEnd;
      attributeStart = valueEnd + 1;
    } else if (
      nameEnd === null &&
      (isWhitespace(code) || (code === slash && position > start + 1))
    ) {
      nameEnd = position;
      attributeStart = position;
    }
  }
  return null;
}

/** Where a comment, CDATA, an instruction or a document type ends; null when the file ends first. */
function endOfOtherMarkup(svg: string, start: number): number | null {
  if (svg.startsWith("<!--", start)) {
    return endAfter(svg, "-->", start + 4);
  }
  if (svg.startsWith(cdataStart, start)) {
    return endAfter(svg, cdataEnd, start + cdataStart.length);
  }
  if (svg.startsWith("<?", start)) {
    return endAfter(svg, "?>", start + 2);
  }
  return endOfDocumentType(svg, start);
}

function endAfter(svg: string, mark: string, from: number): number | null {
  const markStart = svg.indexOf(mark, from);
  return markStart === -1 ? null : markStart + mark.length;
}

/** The document type may declare entities between brackets, with any text in their quotes. */
function endOfDocumentType(svg: string, start: number): number | null {
  let isInBrackets = false;
  let position = start + 2;
  while (position < svg.length) {
    const character = svg.charAt(position);
    let next: number | null = position + 1;
    if (character === '"' || character === "'") {
      next = endAfter(svg, character, position + 1);
    } else if (
      character === "<" &&
      (svg.startsWith("<!--", position) || svg.startsWith("<?", position))
    ) {
      next = endOfOtherMarkup(svg, position);
    } else if (character === "[") {
      isInBrackets = true;
    } else if (character === "]") {
      isInBrackets = false;
    } else if (character === ">" && !isInBrackets) {
      return next;
    }
    if (next === null) {
      return null;
    }
    position = next;
  }
  return null;
}
