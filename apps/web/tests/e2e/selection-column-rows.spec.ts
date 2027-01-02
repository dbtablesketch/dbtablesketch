// A Shift-click on a column's row takes its table (SE-01.1), as on the table's header, on the design
// preview and on the real canvas. A click without Shift is CO-17.1's, in columns.spec.ts.
import { expect, test, type Page } from "@playwright/test";

import {
  card,
  clickHeader,
  openSample,
  selectedTables,
  sides,
  uncoverFromRightPanel,
} from "./canvas-behavior-pages";

async function shiftClickRow(page: Page, tableId: string, columnId: string) {
  const row = card(page, tableId).locator(`[data-column-row="${columnId}"]`);
  await uncoverFromRightPanel(row);
  await row.click({ modifiers: ["Shift"] });
}

for (const side of sides) {
  test(`SE-01.1 Shift-click on a column's row adds its table and takes it out (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await clickHeader(page, "users");
    await shiftClickRow(page, "orders", "orders.status");
    await expect(selectedTables(page).getByRole("heading")).toHaveText("2 tables selected");
    await shiftClickRow(page, "orders", "orders.status");
    await expect(selectedTables(page)).toHaveCount(0);
    await expect(card(page, "orders")).not.toHaveClass(/ring-2/);
    await expect(card(page, "users")).toHaveClass(/ring-2/);
  });
}
