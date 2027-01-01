// The merge of a linked file that changed elsewhere, in the editor against the design preview, pixel for
// pixel in light and dark (PG-19.3, PG-19.8): the dialog with its conflicts of every kind, and the old
// choice with a reason. The editor gets a file whose changes contradict as the preview pretends.
import { expect, test, type Page } from "@playwright/test";

import type { Column, Diagram, Table } from "@dbtablesketch/core-protocol";

import { basePath } from "../../playwright.config";

import { replaceSavedDocument } from "./browser-storage";
import {
  compareElements,
  expectNoDifferences,
  parityPageOptions,
  readFixture,
  themes,
  type Comparison,
} from "./design-parity-pages";
import { chooseDeviceFile, putDeviceFile, useDeviceFiles } from "./device-files";
import { columnOf, mergeDialog, message, oldChoice, pressSave, tableOf } from "./merge-pages";

test.use(parityPageOptions);

const fileName = "orders.dbts.json";
const consentTable = "customer_communication_preferences_and_consent_history";
/** What each row of the dialog is about, in the preview's order; the editor has the core's. */
const rowTexts = ["orders.status", "products", "wishlists", "archived_orders", consentTable];

/** The online shop with a change, as a file. */
function shopAfter(...changes: ((shop: Diagram) => void)[]): string {
  const shop = JSON.parse(readFixture("online-shop").text) as Diagram;
  for (const change of changes) {
    change(shop);
  }
  return `${JSON.stringify(shop, null, 2)}\n`;
}

function addColumn(shop: Diagram, tableName: string, columnName: string): Column {
  const column: Column = {
    ...structuredClone(columnOf(shop, "orders", "note")),
    id: `${tableName}.${columnName}`,
    name: columnName,
    comment: "",
  };
  tableOf(shop, tableName).columns.push(column);
  return column;
}

function addTable(shop: Diagram, tableName: string, columnNames: string[], x: number): void {
  const table: Table = {
    ...structuredClone(tableOf(shop, "archived_orders")),
    id: tableName,
    name: tableName,
    comment: "",
    columns: [],
  };
  shop.schema.tables.push(table);
  shop.layout.tables[tableName] = { ...shop.layout.tables["archived_orders"]!, x, y: 1600 };
  for (const columnName of columnNames) {
    addColumn(shop, tableName, columnName);
  }
}

function removeTable(shop: Diagram, tableName: string): void {
  shop.schema.tables = shop.schema.tables.filter((table) => table.name !== tableName);
  delete shop.layout.tables[tableName];
}

const varchar = (length: number) => ({ name: "varchar", params: [length], array_dims: 0 });

/** What both sides began with. */
function asBefore(shop: Diagram): void {
  shop.schema.enums.push({
    ...structuredClone(shop.schema.enums[0]!),
    id: "order_status",
    name: "order_status",
  });
  columnOf(shop, "orders", "status").type = varchar(20);
  addColumn(shop, "archived_orders", "archived_at");
  addTable(shop, "wishlists", ["product_id"], 0);
  addTable(shop, consentTable, ["customer_id", "consent_id"], 600);
}

function asMine(shop: Diagram): void {
  columnOf(shop, "orders", "status").type = varchar(40);
  tableOf(shop, "products").comment = "Everything that can be ordered.";
  removeTable(shop, "wishlists");
  columnOf(shop, "archived_orders", "archived_at").comment = "When it was moved here";
  columnOf(shop, consentTable, "customer_id").primary_key = true;
}

function asTheirs(shop: Diagram): void {
  columnOf(shop, "orders", "status").type = { enum_id: "order_status", array_dims: 0 };
  tableOf(shop, "products").comment =
    "Everything that can be ordered, also what is no longer sold: an order keeps pointing at its product. See https://example.com/handbook/catalog/products-that-are-no-longer-sold-and-why-they-stay-in-this-table for the rules.";
  addColumn(shop, "wishlists", "shared_with_email_address");
  addColumn(shop, "wishlists", "is_gift_list");
  removeTable(shop, "archived_orders");
  columnOf(shop, consentTable, "consent_id").primary_key = true;
  // The three that go in without a question.
  for (const tableName of ["orders", "order_items", "payments"]) {
    tableOf(shop, tableName).comment = "Changed in the file";
  }
}

const shopId = readFixture("online-shop").diagram.id;

/** The editor with my diagram, linked to a file that had `asBefore` when it was last read. */
async function openLinkedShop(page: Page): Promise<void> {
  await useDeviceFiles(page);
  await page.goto(`${basePath}/`);
  await putDeviceFile(page, fileName, shopAfter(asBefore));
  await chooseDeviceFile(page, "open", fileName);
  await page.getByRole("button", { name: "Open file" }).click();
  await expect(page).toHaveURL(new RegExp(`${basePath}/d/${shopId}$`));
  // Save is heard once the editor is there.
  await expect(page.locator(".svelte-flow__node[data-id]").first()).toBeVisible();
  await pressSave(page);
  await expect(message(page, `Saved to ${fileName}`)).toBeVisible();
  await replaceSavedDocument(page, shopId, shopAfter(asBefore, asMine));
  await page.reload();
  await expect(page.locator(".svelte-flow__node[data-id]").first()).toBeVisible();
}

/** Nothing of the canvas shows at a dialog's round corners; it is compared elsewhere. */
async function hideWhatIsBehind(page: Page): Promise<void> {
  await page.addStyleTag({
    content: '[data-slot="dialog-overlay"] { background: black !important; }',
  });
}

/** Asked by keyboard on both pages, so the focus looks the same. */
async function askAgain(page: Page): Promise<void> {
  await page.bringToFront();
  if ((await page.getByRole("dialog").count()) > 0) {
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  await pressSave(page);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await page.mouse.move(0, 0);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** Gives the conflict of each text a number, since the two pages list them in another order. */
async function numberRows(page: Page): Promise<void> {
  await mergeDialog(page)
    .getByRole("listitem")
    .evaluateAll((rows, texts) => {
      for (const row of rows) {
        const name = row.querySelector("legend .font-medium")?.textContent?.trim() ?? "";
        row
          .querySelector("fieldset")!
          .setAttribute("data-conflict-number", String(texts.indexOf(name)));
      }
    }, rowTexts);
}

for (const theme of themes) {
  test(`PG-19.3 and CV-19.4 the merge dialog matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openLinkedShop(real);
    await putDeviceFile(real, fileName, shopAfter(asBefore, asTheirs));
    await preview.goto(`${basePath}/d/online-shop?show=merge`);
    await expect(mergeDialog(preview)).toBeVisible();
    for (const page of [real, preview]) {
      await hideWhatIsBehind(page);
      await askAgain(page);
      await expect(mergeDialog(page).getByRole("listitem")).toHaveCount(rowTexts.length);
      await numberRows(page);
    }

    const comparisons: Comparison[] = [];
    const compare = async (label: string, selector: string) => {
      for (const page of [preview, real]) {
        await page.locator(selector).scrollIntoViewIfNeeded();
      }
      comparisons.push(
        await compareElements(
          testInfo,
          { page: preview },
          { page: real },
          `${label}, ${theme}`,
          selector,
          selector,
        ),
      );
    };
    const dialog = "[data-merge-dialog]";
    await compare("the title", `${dialog} > [data-slot="dialog-header"]`);
    await compare("the sides for all", `${dialog} > [data-slot="dialog-header"] + div`);
    for (const [rowNumber, rowText] of rowTexts.entries()) {
      await compare(rowText, `${dialog} [data-conflict-number="${rowNumber}"]`);
    }
    await compare("what is below", `${dialog} > [data-merge-conflicts] + div`);
    expectNoDifferences(comparisons);
  });

  test(`PG-19.8 and CV-19.4 the old choice with its reason matches the design preview's in the ${theme} theme`, async ({
    page: real,
    context,
  }, testInfo) => {
    test.setTimeout(120_000);
    const preview = await context.newPage();
    for (const page of [real, preview]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    }
    await openLinkedShop(real);
    const comparisons: Comparison[] = [];
    for (const { reason, change } of [
      { reason: "other_diagram", change: (shop: Diagram) => void (shop.id = "another-shop") },
      { reason: "other_is_locked", change: (shop: Diagram) => void (shop.settings.locked = true) },
    ]) {
      await putDeviceFile(real, fileName, shopAfter(asBefore, change));
      await preview.goto(`${basePath}/d/online-shop?show=merge-refused&reason=${reason}`);
      await expect(oldChoice(preview)).toBeVisible();
      for (const page of [real, preview]) {
        await hideWhatIsBehind(page);
        await askAgain(page);
        await expect(oldChoice(page)).toBeVisible();
      }
      const dialog = "[data-file-changed-dialog]";
      comparisons.push(
        await compareElements(
          testInfo,
          { page: preview },
          { page: real },
          `${reason}, ${theme}`,
          dialog,
          dialog,
        ),
      );
    }
    expectNoDifferences(comparisons);
  });
}
