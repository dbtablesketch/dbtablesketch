// The reader of the image export's SVG (EX-15.3): it knows every element and attribute the renderer
// writes, and refuses any other.
import { expect, test } from "vitest";

import { diagramSvg, type DiagramSvgOptions } from "../canvas-ui/image-export/diagram-svg.ts";
import { printColors } from "../canvas-ui/image-export/image-colors.ts";
import { PdfFonts } from "../docs/pdf/pdf-fonts.ts";
import { readFontFromPackage } from "../docs/pdf/read-font-from-package.ts";
import { everyKindOfObject } from "./every-kind-of-object.ts";
import { drawnTextStyles, pdfTextMeasurer } from "./pdf-text-measurer.ts";
import { knownAttributes, readDrawing, type DrawingElement } from "./read-drawing.ts";

const svgWith = (content: string) => `<svg viewBox="0 0 10 10">${content}</svg>`;

test("EX-15.3 every element and attribute the renderer writes is known, and no other", async () => {
  const measureText = pdfTextMeasurer(
    await PdfFonts.load(everyKindOfObject, readFontFromPackage, drawnTextStyles),
  );
  const onlineDocs: DiagramSvgOptions = {
    style: "onlineDocs",
    background: "style",
    scale: 1,
    notation: "crows_foot",
    gridStyle: "lines",
    colors: printColors,
    lineLabels: "name",
    dialect: "postgresql",
    measureText,
  };
  const seen = new Map<string, Set<string>>();
  const visit = (element: DrawingElement) => {
    const attributes = seen.get(element.name) ?? new Set();
    seen.set(element.name, attributes);
    for (const name of element.attributes.keys()) {
      if (!name.startsWith("data-")) {
        attributes.add(name);
      }
    }
    for (const child of element.children) {
      visit(child);
    }
  };
  for (const options of [
    onlineDocs,
    { ...onlineDocs, notation: "labels", gridStyle: "dots" } as const,
    { ...onlineDocs, style: "print" } as const,
  ]) {
    visit(readDrawing(diagramSvg(everyKindOfObject, options)!.svg).root);
  }
  const sorted = (attributes: Iterable<string>) => [...attributes].toSorted();
  expect(
    Object.fromEntries([...seen].map(([name, attributes]) => [name, sorted(attributes)])),
  ).toEqual(
    Object.fromEntries(
      Object.entries(knownAttributes).map(([name, attributes]) => [name, sorted(attributes)]),
    ),
  );
});

test("EX-15.3 texts and their second color are read, with their characters as they were", () => {
  const { root, viewBox } = readDrawing(
    `<svg viewBox="-5 1.5 10 20"><text x="1" fill="#000000">a &lt;b&gt; &amp;amp;<tspan fill="#ffffff">?</tspan></text></svg>`,
  );
  expect(viewBox).toEqual({ left: -5, top: 1.5, width: 10, height: 20 });
  const [text] = root.children;
  expect(text!.text).toBe("a <b> &amp;");
  expect(text!.attributes.get("x")).toBe("1");
  expect(text!.children[0]!.text).toBe("?");
});

test("EX-15.3 an element or attribute that is new to the drawing is refused", () => {
  expect(() => readDrawing(svgWith('<image x="0"/>'))).toThrow("image");
  expect(() => readDrawing(svgWith('<rect skew="1"/>'))).toThrow("skew");
  expect(() => readDrawing(svgWith("<g>words</g>"))).toThrow("words");
  expect(() => readDrawing(svgWith("<g>"))).toThrow("not open");
  expect(() => readDrawing('<svg viewBox="0 0 10 10">')).toThrow("not a whole SVG");
  expect(() => readDrawing("<svg></svg>")).toThrow("view box");
});
