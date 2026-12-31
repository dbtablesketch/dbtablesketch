// Files from the computer that hold a diagram (EX-13.4, EX-14.5): what every way in gets of an image or
// an HTML file, and that an image which is too large is refused before a byte of it is read (EX-13.5).
import { describe, expect, test, vi } from "vitest";

import { writeDiagramHtml } from "#lib/features/import-export/diagram-html/write-diagram-html.ts";
import { writeDiagramIntoSvg } from "#lib/features/import-export/diagram-in-image/write-diagram-into-image.ts";

import { isOpenableFileName, openedFileFromFile } from "./file-storage.ts";

const documentText = JSON.stringify({ format: "dbtablesketch", name: "Orders" });
const plainSvg = '<svg xmlns="http://www.w3.org/2000/svg"><text>orders</text></svg>';
const fakeHandle = { kind: "file", name: "orders.svg" } as FileSystemFileHandle;

const svgWithDiagram = (): Promise<string> =>
  writeDiagramIntoSvg(plainSvg, new TextEncoder().encode(documentText).buffer);

describe("a file that holds a diagram", () => {
  test.each(["orders.svg", "ORDERS.SVG"])(
    "EX-13.4 %s gives the document in it and never the image's handle",
    async (fileName) => {
      const file = new File([await svgWithDiagram()], fileName);
      const opened = await openedFileFromFile(file, fakeHandle);
      expect(new TextDecoder().decode(opened.bytes)).toBe(documentText);
      expect(opened).toMatchObject({
        name: fileName,
        handle: null,
        stamp: null,
        isTakenOut: true,
      });
    },
  );

  test.each(["orders.dbts.html", "ORDERS.HTML", "orders.htm"])(
    "EX-14.5 %s gives the document in it and never the file's handle",
    async (fileName) => {
      const html = await writeDiagramHtml(new TextEncoder().encode(documentText).buffer, {
        appAddress: "https://example.test/app/",
        name: "Orders",
        tableCount: 0,
        documentFileName: "orders.dbts.json",
      });
      const opened = await openedFileFromFile(new File([html], fileName), fakeHandle);
      expect(new TextDecoder().decode(opened.bytes)).toBe(documentText);
      expect(opened).toMatchObject({ name: fileName, handle: null, isTakenOut: true });
    },
  );

  test("EX-14.5 another HTML file is refused with its message", async () => {
    const file = new File(["<!doctype html><p>orders</p>"], "orders.html");
    await expect(openedFileFromFile(file, null)).rejects.toThrow("This file holds no diagram.");
  });

  test("EX-13.5 an image without a diagram is refused with its message", async () => {
    await expect(openedFileFromFile(new File([plainSvg], "orders.svg"), null)).rejects.toThrow(
      "This image holds no diagram. Images exported with Include the diagram do.",
    );
  });

  test("EX-13.5 an image over 256 MB is refused before a byte of it is read", async () => {
    const file = new File([plainSvg], "orders.png");
    const readBytes = vi.spyOn(file, "arrayBuffer");
    Object.defineProperty(file, "size", { value: 256 * 1024 * 1024 + 1 });
    await expect(openedFileFromFile(file, null)).rejects.toThrow(
      "This image is over the limit of 256 MB, which no image exported here reaches, so it was not read.",
    );
    expect(readBytes).not.toHaveBeenCalled();
  });

  test("PG-09.5 any other file keeps its bytes and its handle", async () => {
    const opened = await openedFileFromFile(new File([documentText], "a.dbts.json"), fakeHandle);
    expect(new TextDecoder().decode(opened.bytes)).toBe(documentText);
    expect(opened.handle).toBe(fakeHandle);
    expect(opened.isTakenOut).toBeUndefined();
  });

  test("EX-14.5 Open takes HTML files", () => {
    expect(["a.dbts.html", "a.HTML", "a.htm", "a.xhtml"].map(isOpenableFileName)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  test("EX-13.4 Open takes PNG and SVG, and no other image", () => {
    expect(["a.png", "a.SVG", "a.webp", "a.jpg"].map(isOpenableFileName)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
