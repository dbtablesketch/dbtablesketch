// The data dictionary's PDF of a large diagram is written quickly and away from the page (DC-05.5;
// the `pdf` budget). A generated diagram is saved in the browser, its docs are opened, and once
// every row is drawn Download PDF is clicked.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { expect, test } from "@playwright/test";

import { generateDiagram } from "../e2e/canvas-diagrams";
import { openSavedDocs } from "../e2e/docs-pages";
import { downloadPdfButton } from "../e2e/docs-pdf-pages";
import { expectPdfWithinBudget, readPdfBudget } from "./pdf-speed-pages";

const budget = readPdfBudget("pdf");

test(`DC-05.5 the PDF of ${budget.tableCount} tables is written within the budget`, async ({
  browser,
}, testInfo) => {
  test.setTimeout(240_000);
  const diagram = JSON.parse(
    generateDiagram(budget.tableCount, { groupSize: 25, badgeEvery: 3, enumEvery: 5 }).text,
  ) as Diagram;
  await expectPdfWithinBudget(
    browser,
    testInfo,
    budget,
    `The PDF of ${budget.tableCount} tables`,
    async (page) => {
      await openSavedDocs(page, diagram);
      await expect(page.locator("html")).toHaveAttribute("data-app-code-prefetched", "true");
      await expect(page.locator("[data-docs-undrawn]")).toHaveCount(0);
      return downloadPdfButton(page);
    },
  );
});
