// The diagram as a PDF from the export dialog (EX-15): what is on its page for the whole diagram, a
// selection and a group, and the page sizes. How it is drawn is tested where it is written
// (write-diagram-pdf.test.ts); every format's name and media type in export-every-format.spec.ts.
import { expect, test, type Locator, type Page } from "@playwright/test";

import type { ReadPdf } from "../../src/lib/features/docs/pdf/read-pdf.ts";

import { clickHeader, openSample, sides } from "./canvas-behavior-pages";
import { generateDiagram } from "./canvas-diagrams";
import { keepPicture } from "./diagram-pdf-pictures";
import { onlineShopDiagram } from "./docs-pages";
import { readPdfBytes } from "./docs-pdf-pages";
import { checkFirstDiagramPdf } from "./export-diagram-pdf-pages";
import {
  downloadBytes,
  exportDialog,
  openExportWithFormat,
  openWideDiagram,
} from "./export-images-pages";

const { tables, groups } = onlineShopDiagram.schema;

/** Whether the page says the name, or the name cut with an ellipsis as the canvas cuts it. */
function showsName({ pages }: ReadPdf, name: string): boolean {
  return pages[0]!.text
    .split(" ")
    .some(
      (word) =>
        word === name ||
        (word.endsWith("…") && word.length > 1 && name.startsWith(word.slice(0, -1))),
    );
}

async function downloadPdf(page: Page, dialog: Locator): Promise<ReadPdf> {
  await expect(dialog.locator("[data-export-file-name]")).toHaveText(/\.pdf$/);
  const pdf = await readPdfBytes(await downloadBytes(page, dialog));
  await expect(exportDialog(page)).toBeHidden();
  expect(pdf.pages).toHaveLength(1);
  return pdf;
}

/** The page the dialog says, in millimeters. */
async function shownPageSize(dialog: Locator): Promise<{ width: number; height: number }> {
  const text = (await dialog.locator("[data-export-page-size]").textContent()) ?? "";
  const match = /([\d,]+) by ([\d,]+) mm/.exec(text);
  if (!match) {
    throw new Error(`No page size in "${text}"`);
  }
  const [, width = "", height = ""] = match;
  return {
    width: Number(width.replaceAll(",", "")),
    height: Number(height.replaceAll(",", "")),
  };
}

/** The file's page is the one the dialog said; its pixels are whole ones, so within a millimeter. */
function expectPageSize({ size }: ReadPdf, shown: { width: number; height: number }): void {
  const millimeters = (points: number) => (points / 72) * 25.4;
  expect(Math.abs(millimeters(size.width) - shown.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(millimeters(size.height) - shown.height)).toBeLessThanOrEqual(1);
}

for (const side of sides) {
  test(`EX-15.4 PDF offers its style and page size in place of pixels, ${side}`, async ({
    page,
  }) => {
    await openSample(page, side);
    const dialog = await openExportWithFormat(page, "PDF");
    await expect(dialog.locator("[data-export-file-name]")).toHaveText("online-shop.pdf");
    const styles = dialog.getByRole("group", { name: "Style" });
    await expect(styles.getByRole("radio", { name: "Online docs" })).toBeChecked();
    const pageSizes = dialog.getByRole("group", { name: "Page size" });
    await expect(pageSizes.locator("label")).toHaveText(["Fit to diagram", "A4", "A3"]);
    await expect(pageSizes.getByRole("radio", { name: "Fit to diagram" })).toBeChecked();
    for (const groupName of ["Quality", "Scale", "Background"]) {
      await expect(dialog.getByRole("group", { name: groupName })).toHaveCount(0);
    }
    await expect(dialog.locator("[data-export-image-size]")).toHaveCount(0);

    await pageSizes.getByText("A4", { exact: true }).click();
    await expect(dialog.locator("[data-export-page-size]")).toContainText(
      /^One page of about (297 by 210|210 by 297) mm, with the diagram at \d+%$/,
    );
  });
}

test("EX-15.1 EX-15.4 the whole diagram is on one page of its own size, at any zoom", async ({
  page,
}) => {
  await openSample(page, "real");
  const dialog = await openExportWithFormat(page, "PDF");
  const shown = await shownPageSize(dialog);
  const pdf = await downloadPdf(page, dialog);
  expect(pdf.title).toBe("Online shop");
  expectPageSize(pdf, shown);
  for (const { name, columns } of tables) {
    expect(showsName(pdf, name), name).toBe(true);
    for (const column of columns) {
      expect(showsName(pdf, column.name), `${name}.${column.name}`).toBe(true);
    }
  }
  for (const { name } of groups) {
    expect(pdf.pages[0]!.text).toContain(name);
  }
  // A note's text, which is wrapped.
  expect(pdf.pages[0]!.text.replaceAll(/\s/g, "")).toContain("onereviewperuserandproduct");
});

test("EX-15.1 a PDF of the selected tables holds only them", async ({ page }) => {
  await openSample(page, "real");
  await clickHeader(page, "orders");
  const dialog = await openExportWithFormat(page, "PDF");
  const whole = await shownPageSize(dialog);
  await dialog.getByText("Selected tables", { exact: true }).click();
  const shown = await shownPageSize(dialog);
  expect(shown.width).toBeLessThan(whole.width);
  const pdf = await downloadPdf(page, dialog);
  expectPageSize(pdf, shown);
  expect(showsName(pdf, "orders")).toBe(true);
  for (const { name } of tables.filter((table) => table.name !== "orders")) {
    expect(showsName(pdf, name), name).toBe(false);
  }
  for (const { name } of groups) {
    expect(pdf.pages[0]!.text).not.toContain(name);
  }
});

test("EX-15.1 a PDF of a group holds the group and its tables", async ({ page }) => {
  await openSample(page, "real");
  const dialog = await openExportWithFormat(page, "PDF");
  await dialog.getByText("A group", { exact: true }).click();
  await dialog.getByRole("combobox", { name: "Group to export" }).selectOption("sales");
  await dialog.getByText("Print", { exact: true }).click();
  const pdf = await downloadPdf(page, dialog);
  expect(pdf.pages[0]!.text).toContain("Sales");
  expect(pdf.pages[0]!.text).not.toContain("Catalog");
  for (const { name, group_id: groupId } of tables) {
    expect(showsName(pdf, name), name).toBe(groupId === "sales");
  }
});

test("EX-15.4 A4 and A3 pages have the paper's size", async ({ page }) => {
  await openSample(page, "real");
  for (const { label, sides: paperSides } of [
    { label: "A4", sides: [595.28, 841.89] },
    { label: "A3", sides: [841.89, 1190.55] },
  ]) {
    const dialog = await openExportWithFormat(page, "PDF");
    await dialog.getByText(label, { exact: true }).click();
    const shown = await shownPageSize(dialog);
    const pdf = await downloadPdf(page, dialog);
    expectPageSize(pdf, shown);
    const { width, height } = pdf.size;
    expect([width, height].toSorted((first, second) => first - second)).toEqual(paperSides);
    expect(showsName(pdf, "orders")).toBe(true);
  }
});

test("EX-15.4 a diagram larger than 200 inches is made smaller, not refused", async ({ page }) => {
  // Two tables 30,000 units apart: 22,500 points at 100%, and too many pixels for an image.
  const generated = generateDiagram(2, { name: "Far apart" });
  const diagram = JSON.parse(generated.text) as {
    schema: { tables: { id: string; name: string }[] };
    layout: { tables: Record<string, { x: number; y: number }> };
  };
  const [firstTable, secondTable] = diagram.schema.tables;
  diagram.layout.tables[firstTable!.id]!.x = 0;
  diagram.layout.tables[secondTable!.id]!.x = 30_000;
  await openWideDiagram(page, { id: generated.id, text: JSON.stringify(diagram) }, 2);

  const dialog = await openExportWithFormat(page, "PDF");
  await expect(dialog.locator("[data-export-page-size]")).toContainText("with the diagram at");
  const pdf = await downloadPdf(page, dialog);
  expect(Math.round(pdf.size.width)).toBe(14_400);
  expect(showsName(pdf, firstTable!.name)).toBe(true);
  expect(showsName(pdf, secondTable!.name)).toBe(true);
});

test("EX-15.5 the PDF's writer and fonts load with the first PDF, from the app's own host", async ({
  page,
}) => {
  await checkFirstDiagramPdf(page, () => openSample(page, "real"));
});

// Each keeps a picture to look at, which CI does for a day (ci.yml, e2e).
for (const [screen, viewport] of [
  ["laptop", { width: 1440, height: 900 }],
  ["phone", { width: 390, height: 844 }],
] as const) {
  test(`the export dialog keeps its title in view with PDF chosen, on a ${screen}`, async ({
    page,
  }) => {
    await openSample(page, "real");
    await page.setViewportSize(viewport);
    const dialog = await openExportWithFormat(page, "PDF");
    await dialog.getByText("A4", { exact: true }).click();
    const pageSizeText = dialog.locator("[data-export-page-size]");
    await pageSizeText.scrollIntoViewIfNeeded();
    await expect(pageSizeText).toBeInViewport();
    await expect(dialog.getByRole("heading", { name: "Export", exact: true })).toBeInViewport({
      ratio: 1,
    });
    keepPicture(`export-dialog-pdf-${screen}`, await page.screenshot());
  });
}
