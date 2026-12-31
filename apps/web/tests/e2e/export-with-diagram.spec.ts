// Images that hold the diagram, written by the editor (EX-13.2, EX-13.3): what is in the file with
// Include the diagram and without it, and that the picture is the same. When the option is on is in
// `export-with-diagram-preview.spec.ts`, and on a server in `tests/server/export-with-diagram.spec.ts`.
import { expect, test, type Page } from "@playwright/test";

import { clickHeader } from "./canvas-behavior-pages";
import { generateDiagram, openDiagramFile } from "./canvas-diagrams";
import { downloadBytes, openExportWithFormat } from "./export-images-pages";
import {
  chunkTypesOf,
  documentsInPng,
  documentsInSvg,
  everythingInPng,
  everythingInSvg,
  includeDiagramOption,
  pixelsInBrowser,
  pixelsOfPng,
  wordsFoundIn,
} from "./images-with-diagram";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Words that no picture shows, each in its own place of the diagram. */
const hiddenWords = {
  description: "zebradescription",
  tableComment: "zebratablecomment",
  columnComment: "zebracolumncomment",
  sampleRow: "zebrasamplerow",
};
/** In the table that is not selected: its name and its comment. */
const outsideWords = { tableName: "zebraoutsidetable", comment: "zebraoutsidecomment" };
const everyHiddenWord = Object.values(hiddenWords);
const everyOutsideWord = Object.values(outsideWords);

type MarkedTable = {
  id: string;
  name: string;
  comment: string;
  columns: { id: string; comment: string }[];
  records: { columns: string[]; rows: unknown[][] } | null;
};

/** Opens three tables with the words in them; returns the first one's id, which has the hidden ones. */
async function openMarkedDiagram(page: Page): Promise<string> {
  const generated = generateDiagram(3, { name: "Marked" });
  const diagram = JSON.parse(generated.text) as {
    description: string;
    schema: { tables: MarkedTable[] };
  };
  diagram.description = hiddenWords.description;
  const [marked, , outside] = diagram.schema.tables;
  marked!.comment = hiddenWords.tableComment;
  marked!.columns[0]!.comment = hiddenWords.columnComment;
  marked!.records = { columns: [marked!.columns[1]!.id], rows: [[hiddenWords.sampleRow]] };
  outside!.name = outsideWords.tableName;
  outside!.comment = outsideWords.comment;
  await openDiagramFile(page, { id: generated.id, text: JSON.stringify(diagram) });
  return marked!.id;
}

/** The selected tables in a format, with the diagram in the image, without it, or as it comes. */
async function exportSelection(
  page: Page,
  formatLabel: "PNG" | "SVG" | "JSON",
  includeDiagram?: boolean,
): Promise<Buffer> {
  const dialog = await openExportWithFormat(page, formatLabel);
  await dialog.getByText("Selected tables", { exact: true }).click();
  if (includeDiagram !== undefined) {
    await includeDiagramOption(dialog).setChecked(includeDiagram);
  }
  return downloadBytes(page, dialog);
}

test("EX-13.2 a PNG holds what the JSON export writes for the scope, and its pixels are the same", async ({
  page,
}) => {
  await clickHeader(page, await openMarkedDiagram(page));
  const held = await exportSelection(page, "PNG", true);
  const plain = await exportSelection(page, "PNG", false);
  const json = await exportSelection(page, "JSON");

  expect(chunkTypesOf(held).filter((type) => type === "iTXt")).toHaveLength(1);
  const documents = documentsInPng(held);
  expect(documents).toHaveLength(1);
  expect(documents[0]!.toString("utf8")).toBe(json.toString("utf8"));
  expect(wordsFoundIn(documents[0]!, everyHiddenWord)).toEqual(everyHiddenWord);
  expect(wordsFoundIn(everythingInPng(held), everyOutsideWord)).toEqual([]);

  const heldPixels = pixelsOfPng(held);
  const plainPixels = pixelsOfPng(plain);
  expect([heldPixels.width, heldPixels.height]).toEqual([plainPixels.width, plainPixels.height]);
  expect(heldPixels.data.equals(plainPixels.data)).toBe(true);
  const heldInBrowser = await pixelsInBrowser(page, held, "image/png");
  const plainInBrowser = await pixelsInBrowser(page, plain, "image/png");
  expect(heldInBrowser.data.equals(plainInBrowser.data)).toBe(true);
});

test("EX-13.2 an SVG holds what the JSON export writes for the scope, and draws the same", async ({
  page,
}) => {
  await clickHeader(page, await openMarkedDiagram(page));
  const held = await exportSelection(page, "SVG", true);
  const plain = await exportSelection(page, "SVG", false);
  const json = await exportSelection(page, "JSON");

  const documents = await documentsInSvg(page, held.toString("utf8"));
  expect(documents).toHaveLength(1);
  expect(documents[0]!.toString("utf8")).toBe(json.toString("utf8"));
  expect(wordsFoundIn(documents[0]!, everyHiddenWord)).toEqual(everyHiddenWord);
  expect(wordsFoundIn(everythingInSvg(held.toString("utf8")), everyOutsideWord)).toEqual([]);

  const heldPixels = await pixelsInBrowser(page, held, "image/svg+xml");
  const plainPixels = await pixelsInBrowser(page, plain, "image/svg+xml");
  expect([heldPixels.width, heldPixels.height]).toEqual([plainPixels.width, plainPixels.height]);
  // The picture is not empty, so equal says something.
  expect(new Set(heldPixels.data).size).toBeGreaterThan(10);
  expect(heldPixels.data.equals(plainPixels.data)).toBe(true);
});

test("EX-13.3 without the option no byte of a PNG says more than the picture", async ({ page }) => {
  await clickHeader(page, await openMarkedDiagram(page));
  const words = [...everyHiddenWord, ...everyOutsideWord];
  // The search finds them where they are.
  const held = await exportSelection(page, "PNG", true);
  expect(wordsFoundIn(held, words)).toEqual([]);
  expect(wordsFoundIn(everythingInPng(held), words)).toEqual(everyHiddenWord);

  const plain = await exportSelection(page, "PNG", false);
  expect(wordsFoundIn(everythingInPng(plain), words)).toEqual([]);
  const chunkTypes = chunkTypesOf(plain);
  for (const textType of ["iTXt", "tEXt", "zTXt", "eXIf"]) {
    expect(chunkTypes).not.toContain(textType);
  }
});

test("EX-13.3 without the option no byte of an SVG says more than the picture", async ({
  page,
}) => {
  await clickHeader(page, await openMarkedDiagram(page));
  const words = [...everyHiddenWord, ...everyOutsideWord];
  const held = (await exportSelection(page, "SVG", true)).toString("utf8");
  expect(wordsFoundIn(everythingInSvg(held), words)).toEqual(everyHiddenWord);

  const plain = (await exportSelection(page, "SVG", false)).toString("utf8");
  expect(wordsFoundIn(everythingInSvg(plain), words)).toEqual([]);
  expect(plain).not.toContain("<metadata");
});
