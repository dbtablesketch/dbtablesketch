// Two people who change the diagram at the same moment (RT-01.3 to RT-01.6, RT-05.5), against the
// real binary: what the server says is held back from both pages until it has both changes, so each
// is made without knowing of the other. Both know afterwards what became of their change.
import type { APIRequestContext, Browser, Locator, Page } from "@playwright/test";

import { card, clickHeader, uncoverLowerRightTables } from "../e2e/canvas-behavior-pages";
import { admin, member } from "./account-steps";
import { shareShopWithMember } from "./access-steps";
import { openOnlineShop, storedDocument } from "./diagram-steps";
import {
  changeAtTheSameMoment,
  followLiveConnection,
  openFollowedShopForAdmin,
  type FollowedConnection,
} from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

type Person = { page: Page; connection: FollowedConnection };
type People = { page: Page; request: APIRequestContext; browser: Browser; origin: string };

/** Ada, the admin, and Bea, the member in the test's own page, both with the online shop open. */
async function openForBoth(people: People): Promise<{ ada: Person; bea: Person }> {
  const { page, request, browser, origin } = people;
  await shareShopWithMember(page, request, "edit");
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  const ada = await openFollowedShopForAdmin(browser, origin);
  await uncoverLowerRightTables(page);
  await uncoverLowerRightTables(ada.page);
  return { ada, bea: { page, connection } };
}

const row = (page: Page, tableId: string, columnId: string) =>
  card(page, tableId).locator(`[data-column-row="${columnId}"]`);
const canvasType = (page: Page, tableId: string, columnId: string) =>
  row(page, tableId, columnId).getByTestId("column-type");
/** Every notice about changes that met. */
const conflictNotices = (page: Page) => page.getByText(/ at the same moment| was not applied: /);
const columnsOf = (page: Page, tableName: string) =>
  page.getByRole("list", { name: `Columns of ${tableName}` });

/** Opens a table in the Tables list, which changes nothing in the diagram. */
async function openInList(page: Page, tableId: string): Promise<void> {
  await clickHeader(page, tableId);
  await page.getByRole("tab", { name: "Tables" }).click();
  await expect(columnsOf(page, tableId)).toBeVisible();
}

async function saveField(field: Locator, text: string): Promise<void> {
  await field.fill(text);
  await field.press("Tab");
}

const renameColumn = (page: Page, columnId: string, name: string) =>
  saveField(page.locator(`[data-column-name="${columnId}"]`), name);
const setType = (page: Page, columnId: string, typeText: string) =>
  saveField(page.locator(`[data-column-type="${columnId}"]`), typeText);

async function storedColumn(page: Page, columnId: string) {
  const { document } = await storedDocument(page);
  const columns = document.schema.tables.flatMap((table) => table.columns);
  return columns.find((column) => column.id === columnId);
}

test("RT-01.3 the name and the type of one column, set at the same moment, both stay", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await openInList(ada.page, "users");
  await openInList(bea.page, "users");
  await changeAtTheSameMoment(
    { ...ada, change: () => renameColumn(ada.page, "users.email", "contact") },
    { ...bea, change: () => setType(bea.page, "users.email", "text") },
  );
  for (const person of [ada, bea]) {
    await expect(row(person.page, "users", "users.email")).toContainText("contact");
    await expect(canvasType(person.page, "users", "users.email")).toHaveText("text");
    await expect(conflictNotices(person.page)).toHaveCount(0);
  }
  expect((await storedColumn(page, "users.email"))?.name).toBe("contact");
  await ada.page.context().close();
});

test("RT-01.3 two columns added to one table at the same moment both stay", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await openInList(ada.page, "categories");
  await openInList(bea.page, "categories");
  const rows = (person: Person) => card(person.page, "categories").locator("[data-column-row]");
  const countBefore = await rows(ada).count();
  const addColumn = async (person: Person) => {
    await person.page.getByTitle(/^Add a column to categories/).click();
    await expect(rows(person)).toHaveCount(countBefore + 1);
  };
  await changeAtTheSameMoment(
    { ...ada, change: () => addColumn(ada) },
    { ...bea, change: () => addColumn(bea) },
  );
  await expect(rows(ada)).toHaveCount(countBefore + 2);
  await expect(rows(bea)).toHaveCount(countBefore + 2);
  await ada.page.context().close();
});

test("RT-01.4 of two types set at the same moment the last stays, and both read both values", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await openInList(ada.page, "users");
  await openInList(bea.page, "users");
  await changeAtTheSameMoment(
    { ...ada, change: () => setType(ada.page, "users.email", "text") },
    { ...bea, change: () => setType(bea.page, "users.email", "varchar(90)") },
  );
  const toAda = `${member.name} set the type of users.email to varchar(90) at the same moment. Yours was text.`;
  const toBea = `${admin.name} set the type of users.email to text at the same moment. Yours, varchar(90), took its place.`;
  await expect(ada.page.getByText(toAda, { exact: true })).toBeVisible();
  await expect(bea.page.getByText(toBea, { exact: true })).toBeVisible();
  await expect(canvasType(ada.page, "users", "users.email")).toHaveText("varchar(90)");
  await expect(canvasType(bea.page, "users", "users.email")).toHaveText("varchar(90)");

  // Whoever has the other's change and sets the field again gives no notice.
  await setType(ada.page, "users.email", "citext");
  await expect(canvasType(bea.page, "users", "users.email")).toHaveText("citext");
  await expect(conflictNotices(ada.page)).toHaveCount(1);
  await expect(conflictNotices(bea.page)).toHaveCount(1);
  await ada.page.context().close();
});

test("RT-01.4 a table that both move at the same moment gives no notice", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await clickHeader(ada.page, "users");
  await clickHeader(bea.page, "users");
  await changeAtTheSameMoment(
    { ...ada, change: () => ada.page.keyboard.press("Shift+ArrowDown") },
    { ...bea, change: () => bea.page.keyboard.press("ArrowDown") },
  );
  // A change after it, which each of them has once the moves are in both documents.
  await openInList(ada.page, "users");
  await renameColumn(ada.page, "users.email", "contact");
  await expect(row(bea.page, "users", "users.email")).toContainText("contact");
  await expect(conflictNotices(ada.page)).toHaveCount(0);
  await expect(conflictNotices(bea.page)).toHaveCount(0);
  await ada.page.context().close();
});

test("RT-01.5 a change to a table that was just deleted is named, with who deleted it", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await clickHeader(ada.page, "users");
  await openInList(bea.page, "users");
  await changeAtTheSameMoment(
    { ...ada, change: () => ada.page.keyboard.press("Delete") },
    { ...bea, change: () => renameColumn(bea.page, "users.email", "contact") },
  );
  const refused = new RegExp(`was not applied: ${admin.name} deleted the table users\\.`);
  await expect(bea.page.getByText(refused)).toHaveCount(1);
  await expect(bea.page.getByText("You wrote: contact")).toBeVisible();
  await expect(card(bea.page, "users")).toHaveCount(0);
  await expect(conflictNotices(ada.page)).toHaveCount(0);
  await ada.page.context().close();
});

test("RT-01.5 a delete takes a change of the same moment along, tells both, and its undo brings back both", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await clickHeader(ada.page, "users");
  await openInList(bea.page, "users");
  await changeAtTheSameMoment(
    { ...bea, change: () => renameColumn(bea.page, "users.email", "contact") },
    { ...ada, change: () => ada.page.keyboard.press("Delete") },
  );
  const toBea = `${admin.name} deleted the table users at the same moment, with your change to it.`;
  const toAda = `${member.name} changed the table users at the same moment. You deleted it with that change.`;
  await expect(bea.page.getByText(toBea, { exact: true })).toBeVisible();
  await expect(ada.page.getByText(toAda, { exact: true })).toBeVisible();
  await expect(card(bea.page, "users")).toHaveCount(0);

  await ada.page.keyboard.press("ControlOrMeta+z");
  await expect(row(ada.page, "users", "users.email")).toContainText("contact");
  await expect(row(bea.page, "users", "users.email")).toContainText("contact");
  await ada.page.context().close();
});

test("RT-01.6 of two primary keys set at the same moment the first stays, and the second is told why", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  await openInList(ada.page, "reviews");
  await openInList(bea.page, "reviews");
  const keyButton = (person: Person, columnName: string, keyType = "") =>
    columnsOf(person.page, "reviews").getByRole("button", {
      name: new RegExp(`^Key type of ${columnName}: ${keyType}`),
    });
  const makePrimary = async (person: Person, columnName: string) => {
    await keyButton(person, columnName).click();
    await person.page.getByRole("menuitemradio", { name: "Primary key" }).click();
    await expect(keyButton(person, columnName, "Primary key")).toBeVisible();
  };
  await changeAtTheSameMoment(
    { ...ada, change: () => makePrimary(ada, "product_id") },
    { ...bea, change: () => makePrimary(bea, "user_id") },
  );
  const reason = `Table reviews already has a primary key (its column product_id); a table can have only one. ${admin.name} changed it at the same moment.`;
  await expect(bea.page.getByText(reason)).toBeVisible();
  for (const person of [ada, bea]) {
    await expect(keyButton(person, "product_id", "Primary key")).toBeVisible();
    await expect(keyButton(person, "user_id", "Primary key")).toHaveCount(0);
  }
  await expect(conflictNotices(ada.page)).toHaveCount(0);
  await ada.page.context().close();
});

test("RT-01.6 two tables given one name at the same moment both stay and are in Issues for both", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  const renameTable = async (person: Person, tableId: string) => {
    const field = person.page.getByRole("tabpanel", { name: "Inspector" }).getByLabel("Name", {
      exact: true,
    });
    await saveField(field, "labels");
    await expect(card(person.page, tableId)).toContainText("labels");
  };
  for (const [person, tableId] of [
    [ada, "categories"],
    [bea, "users"],
  ] as const) {
    await clickHeader(person.page, tableId);
    await person.page.getByRole("tab", { name: "Inspector" }).click();
  }
  await changeAtTheSameMoment(
    { ...ada, change: () => renameTable(ada, "categories") },
    { ...bea, change: () => renameTable(bea, "users") },
  );
  for (const person of [ada, bea]) {
    await expect(card(person.page, "categories")).toContainText("labels");
    await expect(card(person.page, "users")).toContainText("labels");
    const rightPanelButton = person.page.getByRole("button", { name: "Toggle the right panel" });
    if ((await rightPanelButton.getAttribute("aria-pressed")) !== "true") {
      await rightPanelButton.click();
    }
    await person.page.getByRole("tab", { name: "Issues" }).click();
    const issues = person.page.getByRole("tabpanel", { name: "Issues" });
    await expect(issues.locator("li", { hasText: "labels" }).first()).toBeVisible();
    await expect(conflictNotices(person.page)).toHaveCount(0);
  }
  await ada.page.context().close();
});

test("RT-05.5 undoing a dialect change that somebody has built on is refused with their name", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { ada, bea } = await openForBoth({ page, request, browser, origin: server.origin });
  const dialectButton = (person: Person, dialectName: string) =>
    person.page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });
  await dialectButton(bea, "PostgreSQL").click();
  await bea.page.getByRole("menuitemradio", { name: "MySQL" }).click();
  await expect(dialectButton(ada, "MySQL")).toBeVisible();

  await openInList(ada.page, "users");
  await setType(ada.page, "users.created_at", "date");
  await expect(canvasType(bea.page, "users", "users.created_at")).toHaveText("date");
  await bea.page.keyboard.press("ControlOrMeta+z");
  const refusal = `Cannot undo this step: ${admin.name} has changed part of it since.`;
  await expect(bea.page.getByText(refusal, { exact: true })).toBeVisible();
  await expect(dialectButton(bea, "MySQL")).toBeVisible();
  await expect(canvasType(bea.page, "users", "users.created_at")).toHaveText("date");
  await ada.page.context().close();
});
