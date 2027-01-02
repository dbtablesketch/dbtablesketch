// An index on an expression in the Tables list (#1386): its text is shown, and picking columns leaves
// it and the order of the other columns as they are.
import { expect, test } from "@playwright/test";

import { openDiagramFile, tableNode } from "./canvas-diagrams";
import { blogFileText, downloadWithSaveAs } from "./diagram-files";

type BlogTable = {
  name: string;
  columns: { id: string; name: string }[];
  indexes: { parts: unknown[] }[];
};

const postsOf = (documentText: string): BlogTable =>
  JSON.parse(documentText).schema.tables.find((table: BlogTable) => table.name === "posts");

test("an index on an expression shows it, and keeps it when a column is picked", async ({
  page,
}) => {
  const blog = JSON.parse(blogFileText);
  const posts = blog.schema.tables.find((table: BlogTable) => table.name === "posts");
  const [firstColumn, secondColumn] = posts.columns;
  const parts = [
    { expression: "lower(title)", order: "asc" },
    { column_id: firstColumn.id, order: "desc" },
  ];
  posts.indexes = [
    {
      id: "01a2291d-7571-7139-b877-57b368dd6300",
      name: "posts_by_title",
      kind: "index",
      method: null,
      parts,
      comment: "",
    },
  ];
  await openDiagramFile(page, { id: blog.id, text: JSON.stringify(blog) }, "blog");
  await tableNode(page, "posts").locator(".table-header").click();

  const columnsField = page.locator("[data-index-columns]");
  await expect(columnsField).toHaveText(`(lower(title), ${firstColumn.name})`);
  await columnsField.click();
  await page.getByRole("menuitemcheckbox", { name: secondColumn.name, exact: true }).click();
  await page.keyboard.press("Escape");

  await expect(columnsField).toHaveText(
    `(lower(title), ${firstColumn.name}, ${secondColumn.name})`,
  );
  expect(postsOf(await downloadWithSaveAs(page)).indexes[0]!.parts).toEqual([
    ...parts,
    { column_id: secondColumn.id, order: "asc" },
  ]);
});
