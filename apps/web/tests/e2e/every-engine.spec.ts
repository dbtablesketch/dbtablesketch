// The same steps in a diagram of each database (DR-08.7): a table drawn by hand, what is changed on
// it, the Issues panel, code mode, an import, the exported SQL, a switch and the tools. What is
// typed and expected for each database is in ./every-engine-cases.ts; that the SQL runs there is
// proven in src/lib/core/ts-core/export/.
import { readFileSync } from "node:fs";

import { expect, test, type Locator, type Page } from "@playwright/test";

import { basePath } from "../../playwright.config";

import { readSavedDocumentText } from "./browser-storage";
import { linePoint } from "./canvas-behavior-pages";
import { openDiagramFile, tableNode, waitForCanvas } from "./canvas-diagrams";
import {
  codeErrorCount,
  codeProblems,
  codeText,
  pasteCode,
  putCursorBehind,
  showView,
  wholeCode,
} from "./code-mode-pages";
import { enterCheck } from "./columns-checks-pages";
import { blogFileText, blogId, downloadWithSaveAs, saveInBrowser } from "./diagram-files";
import { engineCases, type EngineCase } from "./every-engine-cases";
import {
  expectRelationshipsInStatusBar,
  expectTablesInStatusBar,
  importReading,
  readPastedSql,
  showReview,
  undoLastChange,
} from "./import-dialog-pages";
import { issueAbout, openIssuesPanel } from "./issues-pages";
import { createDiagramButton, toolCounts, toolDialect, toolText } from "./tools-pages";
import { expectTurnedIntoDiagramText, sqlOutput } from "./tools-sql-formatter-pages";

test.use({ viewport: { width: 1800, height: 1000 } });

/** The blog's relationship from `posts.user_id` to `users.id`. */
const userPosts = "01a2291d-7571-713c-92d8-485eb53d0f32";

type SavedDiagram = {
  dialect: string;
  schema: {
    tables: {
      name: string;
      columns: { name: string; type: { name: string; params: unknown[]; array_dims: number } }[];
      indexes: { kind: string; parts: unknown[] }[];
    }[];
    relationships: { id: string; on_delete: string | null }[];
  };
};

const dialectMenuButton = (page: Page, dialectName: string) =>
  page.getByRole("button", { name: `Dialect: ${dialectName}. Change the dialect` });

const columnList = (page: Page, tableName: string) =>
  page.getByRole("list", { name: `Columns of ${tableName}`, exact: true });

const typeField = (page: Page, columnName: string) =>
  page.getByRole("combobox", { name: `Type of column ${columnName}`, exact: true });

const canvasRow = (page: Page, tableName: string, columnName: string): Locator =>
  tableNode(page, tableName)
    .locator("[data-column-row]")
    .filter({ has: page.getByText(columnName, { exact: true }) });

const canvasType = (page: Page, tableName: string, columnName: string) =>
  canvasRow(page, tableName, columnName).getByTestId("column-type");

/** Opens the blog (users: id, email; posts: id, user_id) as a diagram of the database. */
async function openBlog(page: Page, { dialect, keyType }: EngineCase, emailType?: string) {
  const blog = JSON.parse(blogFileText) as SavedDiagram;
  blog.dialect = dialect;
  for (const { columns } of blog.schema.tables) {
    for (const column of columns) {
      if (column.name !== "email") {
        column.type.name = keyType;
      } else if (emailType) {
        column.type = { name: emailType, params: [], array_dims: 0 };
      }
    }
  }
  await openDiagramFile(page, { id: blogId, text: JSON.stringify(blog) }, "blog");
}

/** Opens a table in the Tables list with a click on its header on the canvas. */
async function openTable(page: Page, tableName: string) {
  await tableNode(page, tableName).locator(".table-header").click();
  await expect(columnList(page, tableName)).toBeVisible();
}

/** Starts an empty diagram of the database in the New diagram dialog. */
async function startDiagram(page: Page, engineName: string) {
  await page.goto(`${basePath}/`);
  await page.getByRole("button", { name: "New diagram" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New diagram" });
  await dialog.getByRole("textbox", { name: "Name" }).fill("Shop");
  await dialog.getByRole("radio", { name: engineName }).check();
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Shop");
  await expect(dialectMenuButton(page, engineName)).toBeVisible();
}

/** Adds a table with T and names it. */
async function addTable(page: Page, tableName: string) {
  const nameField = page.getByRole("textbox", { name: "Name", exact: true });
  // The editor of a new diagram loads in the background, so T is pressed again until it works.
  await expect(async () => {
    await page.locator("body").press("t");
    await expect(nameField).toBeFocused({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });
  await nameField.fill(tableName);
  await nameField.press("Enter");
  await expect(tableNode(page, tableName)).toBeVisible();
  await expect(columnList(page, tableName)).toBeVisible();
}

/** Adds a column with Add column, and goes on to its type, which has the focus then. */
async function addColumn(page: Page, tableName: string, columnName: string) {
  await columnList(page, tableName)
    .locator("..")
    .getByRole("button", { name: "Add column", exact: true })
    .click();
  await expect(page.getByRole("textbox", { name: /^Name of column column_\d+$/ })).toBeFocused();
  await page.keyboard.type(columnName);
  await page.keyboard.press("Enter");
  await expect(typeField(page, columnName)).toBeFocused();
}

/** Types a column's type and leaves the field, which keeps it. */
async function setType(page: Page, columnName: string, typeText: string) {
  await typeField(page, columnName).fill(typeText);
  await typeField(page, columnName).press("Tab");
}

/** Opens a column's attributes row in the Tables list. */
async function openAttributes(page: Page, tableName: string, columnName: string) {
  await columnList(page, tableName)
    .locator("[data-column-editor]")
    .filter({ has: typeField(page, columnName) })
    .locator("[data-column-attributes-toggle]")
    .click();
  const attributesRow = page.getByRole("group", {
    name: `Attributes of ${columnName}`,
    exact: true,
  });
  await expect(attributesRow).toBeVisible();
  return attributesRow;
}

/** Downloads the SQL of the whole diagram for the database. */
async function exportedSql(page: Page, engineName: string): Promise<string> {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ControlOrMeta+e");
  const dialog = page.getByRole("dialog", { name: "Export" });
  await dialog.getByText(engineName, { exact: true }).click();
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download" }).click();
  return readFileSync(await (await downloading).path(), "utf8");
}

const drawnRows = (page: Page) =>
  page.locator("[data-table-node] [data-column-row]").allInnerTexts();

for (const engine of engineCases) {
  test.describe(`the same steps on ${engine.name}`, () => {
    test(`DR-08.7 DB-01.1 a table drawn by hand is the SQL of ${engine.name}`, async ({ page }) => {
      await startDiagram(page, engine.name);
      await addTable(page, "orders");
      await expect(typeField(page, "id")).toHaveValue(engine.keyType);
      const keyAttributes = await openAttributes(page, "orders", "id");
      await keyAttributes
        .getByRole("checkbox", { name: engine.countingLabel, exact: true })
        .check();
      await expect(canvasRow(page, "orders", "id").locator("[data-auto-increment]")).toHaveText(
        "AI",
      );

      for (const [columnName, typeText, shownType] of [
        ["details", engine.ownType, engine.ownType],
        ["placed_at", engine.timeType, engine.timeType],
        ["total", "int", /^int(eger)?$/],
      ] as const) {
        await addColumn(page, "orders", columnName);
        await setType(page, columnName, typeText);
        await expect(canvasType(page, "orders", columnName)).toHaveText(shownType);
      }

      const timeAttributes = await openAttributes(page, "orders", "placed_at");
      const defaultField = timeAttributes.getByRole("textbox", { name: "Default" });
      await defaultField.fill(engine.timeDefault);
      await defaultField.press("Enter");
      await expect(
        canvasRow(page, "orders", "placed_at").locator("[data-default-value]"),
      ).toHaveAttribute("title", `Default ${engine.timeDefault}`);

      const totalAttributes = await openAttributes(page, "orders", "total");
      await totalAttributes.getByRole("button", { name: "Add check to total" }).click();
      await enterCheck(totalAttributes, "total", 1, "total > 0");
      await expect(canvasRow(page, "orders", "total").locator("[data-check-badge]")).toHaveText(
        "CK",
      );

      if (engine.enumOnCanvas !== null) {
        await addColumn(page, "orders", "status");
        await typeField(page, "status").fill("enum");
        await typeField(page, "status").press("Enter");
        const valueField = page.getByRole("textbox", { name: "Add a value to status" });
        await expect(valueField).toBeFocused();
        const values = page
          .getByRole("list", { name: "Values of status" })
          .locator("[data-enum-chip]");
        await valueField.fill("open");
        await valueField.press("Enter");
        await expect(values).toHaveText(["open"]);
        await valueField.fill("paid");
        await valueField.press("Enter");
        await expect(values).toHaveText(["open", "paid"]);
        await expect(canvasType(page, "orders", "status")).toHaveText(engine.enumOnCanvas);
      }

      const sql = await exportedSql(page, engine.name);
      for (const part of engine.drawnSql) {
        expect(sql).toMatch(part);
      }
    });

    test(`DR-08.7 PG-08.1 an action, an index and a relationship on ${engine.name} are there after a reload`, async ({
      page,
    }) => {
      await openBlog(page, engine);
      const middle = await linePoint(page, userPosts);
      await page.mouse.click(middle.x, middle.y);
      const popup = page.getByTestId("relationship-popup");
      await popup.getByRole("button", { name: "Options" }).click();
      const onDelete = popup.getByRole("combobox", { name: "On delete" });
      await onDelete.selectOption({ label: "set null" });
      await expect(onDelete).toHaveValue("set_null");

      await openTable(page, "posts");
      await page.keyboard.press("ControlOrMeta+Quote");
      const newIndex = page.getByRole("group", { name: "New index" });
      await newIndex.getByRole("combobox").selectOption({ label: "Unique" });
      for (const columnName of ["user_id", "id"]) {
        await newIndex.getByRole("button", { name: columnName, exact: true }).click();
      }
      await newIndex.getByRole("button", { name: "Add", exact: true }).click();
      await expect(newIndex).toHaveCount(0);
      await expect(
        page.getByRole("region", { name: "Indexes of posts" }).locator("[data-index-columns]"),
      ).toHaveText("(user_id, id)");

      await openTable(page, "users");
      await columnList(page, "users")
        .getByRole("button", { name: "More actions for column email" })
        .click();
      await page.getByRole("menuitem", { name: /^Link to/ }).click();
      await page.getByRole("combobox", { name: "Find a table or column" }).fill("posts.id");
      await expect(page.getByRole("option", { name: "posts.id" })).toBeVisible();
      await page.keyboard.press("Enter");
      await expectRelationshipsInStatusBar(page, 2);

      await saveInBrowser(page);
      const saved = JSON.parse((await readSavedDocumentText(page, blogId)) ?? "") as SavedDiagram;
      expect(saved.dialect).toBe(engine.dialect);
      expect(saved.schema.relationships).toHaveLength(2);
      expect(saved.schema.relationships.find(({ id }) => id === userPosts)?.on_delete).toBe(
        "set_null",
      );
      const savedPosts = saved.schema.tables.find(({ name }) => name === "posts");
      expect(savedPosts?.indexes.map(({ kind, parts }) => [kind, parts.length])).toContainEqual([
        "unique",
        2,
      ]);
      const rowsBefore = await drawnRows(page);

      await page.reload();
      await waitForCanvas(page);
      await expect(dialectMenuButton(page, engine.name)).toBeVisible();
      await expectRelationshipsInStatusBar(page, 2);
      await expect.poll(() => drawnRows(page)).toEqual(rowsBefore);
      expect(await exportedSql(page, engine.name)).toContain("ON DELETE SET NULL");
      await expect(page.getByRole("dialog", { name: "Export" })).toBeHidden();
      const opened = JSON.parse(await downloadWithSaveAs(page)) as SavedDiagram;
      expect(opened.schema).toEqual(saved.schema);
    });

    test(`DR-08.7 CO-03.3 a type of another database on ${engine.name} is ${engine.isForeignTypeAnIssue ? "an issue until it is undone" : "kept without an issue"}`, async ({
      page,
    }) => {
      await openBlog(page, engine);
      await openIssuesPanel(page);
      await openTable(page, "users");
      const issue = issueAbout(
        page,
        `users.email uses ${engine.foreignType}, which is not a ${engine.name} type`,
      );
      await expect(canvasType(page, "users", "email")).toHaveText("varchar(255)");
      await expect(issue).toHaveCount(0);
      await setType(page, "email", engine.foreignType);
      // The change is on the canvas, so the core has checked it.
      await expect(canvasType(page, "users", "email")).toHaveText(engine.foreignType);
      await expect(issue).toHaveCount(engine.isForeignTypeAnIssue ? 1 : 0);

      await undoLastChange(page);
      await expect(canvasType(page, "users", "email")).toHaveText("varchar(255)");
      await expect(issue).toHaveCount(0);
    });

    test(`DR-08.7 CM-06.2 CM-05.4 code mode offers the types of ${engine.name}, draws a typed column and tells a mistake`, async ({
      page,
    }) => {
      await openBlog(page, engine);
      await showView(page, "Split");
      // The canvas draws only the tables in view, and it has half the room now.
      await page.keyboard.press("Shift+Digit1");
      await expect(tableNode(page, "users")).toBeVisible();
      // The syntax by example above the tables has the same line behind its //, so the line break
      // before it is looked for too.
      const emailLine = /\n +email .*$/m.exec(await wholeCode(page))![0];
      await putCursorBehind(page, emailLine);
      await page.keyboard.press("Enter");
      await page.keyboard.type(`payload ${engine.ownTypeStart}`);
      const completions = page.getByRole("listbox", { name: "Completions" });
      await expect(
        completions.getByRole("option", { name: new RegExp(`^${engine.ownType}`) }),
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(completions).toHaveCount(0);
      await expect(codeText(page)).toBeFocused();
      await page.keyboard.type(engine.ownType.slice(engine.ownTypeStart.length));
      await expect(canvasType(page, "users", "payload")).toHaveText(
        new RegExp(`^${engine.ownType}\\??$`),
      );
      await expect(codeErrorCount(page)).toHaveCount(0);

      await putCursorBehind(page, `payload ${engine.ownType}`);
      await pasteCode(page, " [shiny]");
      await expect(codeErrorCount(page)).toHaveText("1 error");
      await expect(codeProblems(page)).toContainText('"shiny" is no setting of a column.');
      await page.keyboard.press("ControlOrMeta+z");
      await expect(codeErrorCount(page)).toHaveCount(0);
      await expect(canvasRow(page, "users", "payload")).toHaveCount(1);
    });

    test(`DR-08.7 IM-13.1 a dump of ${engine.name} is known, goes into a diagram that has tables and comes out again`, async ({
      page,
    }) => {
      await openBlog(page, engine);
      const dialog = await readPastedSql(page, engine.dump);
      await expect(dialog.getByRole("combobox", { name: /^SQL dialect/ })).toHaveValue(
        engine.dialect,
      );
      await showReview(dialog);
      await expect(dialog.locator("[data-import-counts]")).toHaveText(
        /^1 table, 3 columns, 1 relationship/,
      );
      await importReading(dialog);
      await expectTablesInStatusBar(page, 3);
      await expectRelationshipsInStatusBar(page, 2);

      const sql = await exportedSql(page, engine.name);
      for (const tableName of ["users", "posts", "gift_cards"]) {
        expect(sql).toMatch(new RegExp(`CREATE TABLE [^\\s(]*${tableName}`));
      }
    });

    test(`DR-08.7 DB-14.1 a switch from ${engine.name} to ${engine.switchTo} is taken back in one step`, async ({
      page,
    }) => {
      await openBlog(page, engine, engine.ownType);
      const emailType = canvasType(page, "users", "email");
      await expect(emailType).toHaveText(engine.ownType);
      await dialectMenuButton(page, engine.name).click();
      await page.getByRole("menuitemradio", { name: engine.switchTo }).click();
      await expect(dialectMenuButton(page, engine.switchTo)).toBeVisible();
      await expect(emailType).toHaveText(engine.ownTypeThere);

      await undoLastChange(page);
      await expect(dialectMenuButton(page, engine.name)).toBeVisible();
      await expect(emailType).toHaveText(engine.ownType);
    });

    test(`DR-08.7 IM-12.3 a dump and DBML become diagrams of ${engine.name} on the tools pages`, async ({
      page,
    }) => {
      await page.goto(`${basePath}/tools/sql-to-diagram`);
      await toolText(page).fill(engine.dump);
      await expect(toolCounts(page)).toHaveText(/^1 table, 3 columns/);
      await expect(page.locator("[data-tool-dialect]")).toHaveText(`Read as ${engine.name}`);
      await createDiagramButton(page).click();
      await expect(dialectMenuButton(page, engine.name)).toBeVisible();
      await expectTablesInStatusBar(page, 1);

      await page.goto(`${basePath}/tools/dbml-to-diagram`);
      await toolDialect(page).selectOption(engine.name);
      await toolText(page).fill(
        `Table gift_cards {\n  id ${engine.keyType} [pk]\n  details ${engine.ownType} [not null]\n}`,
      );
      await expect(toolCounts(page)).toHaveText(/^1 table, 2 columns/);
      await createDiagramButton(page).click();
      await expect(dialectMenuButton(page, engine.name)).toBeVisible();
      await expect(canvasType(page, "gift_cards", "details")).toHaveText(engine.ownType);
    });

    test(`DR-08.7 TL-01.6 the formatter reads the quotes of ${engine.name} and hands its choice on`, async ({
      page,
    }) => {
      await page.goto(`${basePath}/tools/sql-formatter`);
      await toolDialect(page).selectOption(engine.name);
      await toolText(page).fill(engine.query);
      await expect(sqlOutput(page)).toHaveValue(engine.formattedQuery);
      await expectTurnedIntoDiagramText(page, engine.dialect);
    });
  });
}
