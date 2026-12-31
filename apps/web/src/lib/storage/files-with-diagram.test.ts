// Files from the computer that hold a diagram (EX-13.4): what every way in gets of an image, and
// that an image which is too large is refused before a byte of it is read (EX-13.5).
import { describe, expect, test, vi } from "vitest";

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

  test("EX-13.4 Open takes PNG and SVG, and no other image", () => {
    expect(["a.png", "a.SVG", "a.webp", "a.jpg"].map(isOpenableFileName)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});
