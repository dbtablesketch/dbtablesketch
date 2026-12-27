// The diagram's PDF is written quickly and away from the page, also with 500 tables (EX-15.5; the
// `diagramPdf` budget). A generated diagram is opened in the real editor, PDF is chosen in the
// export dialog, and Download is clicked. A smaller diagram is measured too, for its file's size.
import { expect, test } from "@playwright/test";

import { generateDiagram, openDiagramFile } from "../e2e/canvas-diagrams";
import { openExportWithFormat } from "../e2e/export-images-pages";
import { expectPdfWithinBudget, readPdfBudget } from "./pdf-speed-pages";

const budget = readPdfBudget("diagramPdf");

for (const tableCount of [100, budget.tableCount]) {
  test(`EX-15.5 the diagram's PDF of ${tableCount} tables is written within the budget`, async ({
    browser,
  }, testInfo) => {
    test.setTimeout(240_000);
    const diagram = generateDiagram(tableCount, {
      groupSize: 25,
      noteEvery: 40,
      badgeEvery: 3,
      enumEvery: 5,
    });
    await expectPdfWithinBudget(
      browser,
      testInfo,
      budget,
      `The diagram's PDF of ${tableCount} tables`,
      async (page) => {
        await openDiagramFile(page, diagram);
        await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
        const dialog = await openExportWithFormat(page, "PDF");
        return dialog.getByRole("button", { name: "Download" });
      },
    );
  });
}
