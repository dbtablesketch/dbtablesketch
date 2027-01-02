// The files that hold the diagram in the export dialog (EX-13.1, EX-14.1): the option for PNG and
// SVG on both pages, and the HTML file under Code. The file itself is in `export-html-file.spec.ts`.
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { pressTab } from "./browser-abilities";
import { openSample, sides } from "./canvas-behavior-pages";
import { exportDialog, openExportWithFormat } from "./export-images-pages";

const imageLine =
  "Whoever has the image can open the diagram, with its comments, notes and sample data.";
const fileLine =
  "Whoever has the file can open the diagram, with its comments, notes and sample data.";

for (const side of sides) {
  for (const formatLabel of ["PNG", "SVG"]) {
    test(`EX-13.1 ${formatLabel} has Include the diagram with its line, on each time the dialog opens (${side})`, async ({
      page,
    }) => {
      await openSample(page, side);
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

  test(`EX-13.1 no other format has Include the diagram (${side})`, async ({ page }) => {
    await openSample(page, side);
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
}

for (const side of sides) {
  test(`EX-14.1 HTML file is under Code, with its line and the address it opens (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const dialog = await openExportWithFormat(page, "HTML file");
    const codeFormats = dialog.getByRole("group", { name: "Code", exact: true });
    await expect(codeFormats.getByRole("radio", { name: "HTML file", exact: true })).toBeChecked();
    await expect(dialog.getByText(fileLine)).toBeVisible();
    await expect(dialog.locator("[data-export-html-address]")).toHaveText(
      `${appOrigin}${basePath}/`,
    );
    await expect(dialog.locator("[data-export-file-name]")).toHaveText("online-shop.dbts.html");
    const download = dialog.getByRole("button", { name: "Download" });
    if (side === "preview") {
      await expect(download).toBeDisabled();
      await expect(dialog).toContainText("HTML file export comes with the editor");
    } else {
      await expect(download).toBeEnabled();
    }
  });
}

for (const side of sides) {
  test(`EX-13.1 Tab reaches Include the diagram and Space changes it (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    const dialog = await openExportWithFormat(page, "PNG");
    const option = dialog.getByRole("checkbox", { name: "Include the diagram", exact: true });
    await dialog.getByRole("radio", { name: "PNG", exact: true }).focus();
    await expect(async () => {
      await pressTab(page);
      await expect(option).toBeFocused({ timeout: 100 });
    }).toPass();
    await page.keyboard.press("Space");
    await expect(option).not.toBeChecked();
    await page.keyboard.press("Space");
    await expect(option).toBeChecked();
    await expect(dialog).toBeVisible();
  });
}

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
