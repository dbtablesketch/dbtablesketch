// The files that hold the diagram in the design preview's export dialog, for the owner's look
// (EX-13.1, EX-14.1): the option for PNG and SVG, and the HTML file under Code. Until the editor
// writes them it shows no option and says that the HTML file is not available yet.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { openSample } from "./canvas-behavior-pages";
import { exportDialog, openExportWithFormat } from "./export-images-pages";

const imageLine =
  "Whoever has the image can open the diagram, with its comments, notes and sample data.";
const fileLine =
  "Whoever has the file can open the diagram, with its comments, notes and sample data.";

for (const formatLabel of ["PNG", "SVG"]) {
  test(`${formatLabel} has Include the diagram with its line, on each time the dialog opens`, async ({
    page,
  }) => {
    await openSample(page, "preview");
    const dialog = await openExportWithFormat(page, formatLabel);
    const option = dialog.getByRole("checkbox", { name: "Include the diagram", exact: true });
    await expect(option).toBeChecked();
    await expect(option).toHaveAccessibleDescription(imageLine);
    await expect(dialog.getByText(imageLine)).toBeVisible();

    await option.uncheck();
    await dialog.getByText("Print", { exact: true }).click();
    // Kept while the dialog is open, over a change of the format too.
    await dialog.getByText("JPG", { exact: true }).click();
    await dialog.getByText(formatLabel, { exact: true }).click();
    await expect(option).not.toBeChecked();
    await page.keyboard.press("Escape");

    await openExportWithFormat(page, formatLabel);
    await expect(option).toBeChecked();
    // The other options stay as they were chosen.
    await expect(dialog.getByRole("radio", { name: /^Print/ })).toBeChecked();
  });
}

test("no other format has Include the diagram", async ({ page }) => {
  await openSample(page, "preview");
  const dialog = await openExportWithFormat(page, "PNG");
  const option = dialog.getByRole("checkbox", { name: "Include the diagram", exact: true });
  await expect(option).toBeVisible();
  const formatLabels: string[] = [];
  for (const category of ["SQL", "Image", "Code", "Docs"]) {
    const group = dialog.getByRole("group", { name: category, exact: true });
    formatLabels.push(...(await group.locator("label").allInnerTexts()));
  }
  expect(formatLabels).toContain("WebP");
  for (const formatLabel of formatLabels.map((label) => label.trim())) {
    await dialog.getByText(formatLabel, { exact: true }).click();
    await expect(dialog.getByRole("radio", { name: formatLabel, exact: true })).toBeChecked();
    await expect(option, formatLabel).toHaveCount(["PNG", "SVG"].includes(formatLabel) ? 1 : 0);
  }
});

test("HTML file is under Code, with its line and the address it opens", async ({ page }) => {
  await openSample(page, "preview");
  const dialog = await openExportWithFormat(page, "HTML file");
  const codeFormats = dialog.getByRole("group", { name: "Code", exact: true });
  await expect(codeFormats.getByRole("radio", { name: "HTML file", exact: true })).toBeChecked();
  await expect(dialog.getByText(fileLine)).toBeVisible();
  await expect(dialog.locator("[data-export-html-address]")).toHaveText(`${appOrigin}${basePath}/`);
  await expect(dialog.locator("[data-export-file-name]")).toHaveText("online-shop.dbts.html");
  await expect(dialog.getByRole("button", { name: "Download" })).toBeDisabled();
  await expect(dialog).toContainText("HTML file export comes with the editor");
});

test("the editor shows no option yet and says that the HTML file is not available", async ({
  page,
}) => {
  await openSample(page, "real");
  const dialog = await openExportWithFormat(page, "PNG");
  await expect(dialog.getByRole("checkbox", { name: "Include the diagram" })).toHaveCount(0);
  await dialog.getByText("HTML file", { exact: true }).click();
  await expect(dialog).toContainText("HTML file export is not available yet.");
  await expect(dialog.getByRole("button", { name: "Download" })).toBeDisabled();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe finds nothing in the option and the HTML file's lines (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openSample(page, "preview");
    const dialog = await openExportWithFormat(page, "PNG");
    for (const formatLabel of ["PNG", "HTML file"]) {
      await dialog.getByText(formatLabel, { exact: true }).click();
      await expect(exportDialog(page).getByRole("radio", { name: formatLabel })).toBeChecked();
      const results = await new AxeBuilder({ page }).include("[data-export-dialog]").analyze();
      expect(results.violations, formatLabel).toEqual([]);
    }
  });
}
