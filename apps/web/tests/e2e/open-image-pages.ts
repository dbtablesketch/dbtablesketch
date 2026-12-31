// Steps of the tests about opening an image or an HTML file that holds a diagram (EX-13.4, EX-13.6,
// EX-14.5), on the static build and on a server.
import { expect, type Page } from "@playwright/test";

import { downloadBytes, openExportWithFormat } from "./export-images-pages";
import { includeDiagramOption } from "./images-with-diagram";

export type ImageFormatLabel = "PNG" | "SVG";
export type ScopeLabel = "Whole diagram" | "Selected tables" | "A group";

/** Exports the scope of the open diagram; an image has the diagram in it. */
export async function exportScope(
  page: Page,
  formatLabel: ImageFormatLabel | "JSON",
  scopeLabel: ScopeLabel = "Whole diagram",
): Promise<Buffer> {
  const dialog = await openExportWithFormat(page, formatLabel);
  await dialog.getByText(scopeLabel, { exact: true }).click();
  if (formatLabel !== "JSON") {
    await includeDiagramOption(dialog).setChecked(true);
  }
  return downloadBytes(page, dialog);
}

/** The document without what a new diagram has of its own: its id and its times. */
export function withoutIdAndTimes(documentText: string | Buffer): Record<string, unknown> {
  const document = JSON.parse(documentText.toString()) as {
    id?: string;
    meta?: { created_at?: string; updated_at?: string };
  };
  delete document.id;
  delete document.meta?.created_at;
  delete document.meta?.updated_at;
  return document;
}

/** The id of the diagram whose editor is open, once it is another one than before. */
export async function openedDiagramId(page: Page, idBefore: string): Promise<string> {
  await expect(page).toHaveURL((url) => {
    const id = /\/d\/([^/]+)$/.exec(url.pathname)?.[1];
    return id !== undefined && id !== idBefore;
  });
  return new URL(page.url()).pathname.split("/").at(-1)!;
}

/** Opens a file with a button or menu item that shows the browser's file chooser. */
export async function chooseImage(
  page: Page,
  openChooser: () => Promise<void>,
  image: { name: string; bytes: Buffer },
): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await openChooser();
  await (
    await chooser
  ).setFiles({ name: image.name, mimeType: mediaTypeOf(image.name), buffer: image.bytes });
}

export function mediaTypeOf(fileName: string): string {
  if (fileName.endsWith(".html")) {
    return "text/html";
  }
  return fileName.endsWith(".svg") ? "image/svg+xml" : "image/png";
}

export const noDiagramMessage =
  "This image holds no diagram. Images exported with Include the diagram do.";

const outsideAddress = "https://outside.example/picture.png";

/**
 * The SVG with everything an SVG can try: a script, an `onload`, an outside image and entities that
 * grow to a thousand billion letters.
 */
export function withAttacks(svg: string): Buffer {
  const entities = Array.from(
    { length: 12 },
    (_, level) => `<!ENTITY grow${level + 1} "${`&grow${level};`.repeat(10)}">`,
  ).join("\n");
  const documentType = `<!DOCTYPE svg [\n<!ENTITY grow0 "x">\n${entities}\n]>`;
  const inside =
    `<script>globalThis.hasImageRun = true;</script>` +
    `<image href="${outsideAddress}" width="9" height="9"/><text>&grow12;</text>`;
  const attacked = svg.replace(
    /<svg\b([^>]*)>/,
    (_, attributes: string) =>
      `${documentType}<svg onload="globalThis.hasImageRun = true"${attributes}>${inside}`,
  );
  expect(attacked).toContain(outsideAddress);
  return Buffer.from(attacked);
}

/**
 * Lists what the page asks for from now on, besides the app's own files, and the types of the
 * `blob:` addresses it makes: an SVG or a page given one could be drawn. Call it before the page is opened.
 */
export async function watchForDrawnImages(page: Page, appOrigin: string) {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (!request.url().startsWith(appOrigin)) {
      requests.push(request.url());
    }
  });
  await page.addInitScript(() => {
    const blobTypes: string[] = [];
    Object.assign(globalThis, { blobTypes });
    const createObjectURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (source) => {
      blobTypes.push(source instanceof Blob ? source.type : "");
      return createObjectURL(source);
    };
  });
  return {
    /** Nothing ran, nothing outside was asked for, and no SVG or page got an address. */
    expectNothingDrawn: async () => {
      expect(requests.filter((address) => !/^(blob|data):/.test(address))).toEqual([]);
      const { hasRun, blobTypes } = await page.evaluate(() => ({
        hasRun: "hasImageRun" in globalThis,
        blobTypes: (globalThis as unknown as { blobTypes: string[] }).blobTypes,
      }));
      expect(hasRun).toBe(false);
      expect(blobTypes.filter((type) => /svg|html/.test(type))).toEqual([]);
    },
  };
}
