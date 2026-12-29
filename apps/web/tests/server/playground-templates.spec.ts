// The start page's templates (TP-01) and tools (IM-12.5) in the playground (/draw) of the server
// build: a template's diagram is kept in the browser, and the server is told nothing.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { readSavedDocumentText } from "../e2e/browser-storage";
import { waitForCanvas } from "../e2e/canvas-diagrams";
import {
  chooseTemplate,
  startPageTools,
  templateCard,
  templateCards,
} from "../e2e/start-page-pages";
import { setUpThroughApi } from "./account-steps";
import { recordRequests, setPlaygroundTableCap, unexpectedRequests } from "./playground-pages";
import { expect, test } from "./server-fixture";

test("TP-01.1 TP-01.2 /draw has the templates, and one opens as a diagram kept in the browser", async ({
  page,
  request,
  server,
}) => {
  await setUpThroughApi(request);
  const requests = recordRequests(page);
  await page.goto("/draw");
  await expect(templateCards(page)).toHaveCount(5);

  await chooseTemplate(page, "Blog");
  await waitForCanvas(page);

  await expect(page).toHaveURL(/\/draw\/d\/[^/]+$/);
  const diagramId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  expect(await readSavedDocumentText(page, diagramId, playgroundDiagrams)).toContain(
    '"name": "Blog"',
  );
  expect(unexpectedRequests(requests, server.origin)).toEqual([]);
});

test("PG-02.3 a template with more tables than the playground's cap opens nothing", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await setPlaygroundTableCap(request, 9);
  await page.goto("/draw");

  await templateCard(page, "Online shop").click();
  await expect(page.getByText("This instance allows 9 tables per diagram")).toBeVisible();
  await expect(page).toHaveURL(/\/draw$/);
  await expect(page.getByText("No diagrams in this browser yet")).toBeVisible();

  await chooseTemplate(page, "Blog");
});

test("IM-12.5 /draw has the section Tools, and a card opens its page", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await page.goto("/draw");
  await expect(startPageTools(page).getByRole("link")).toHaveText([
    "SQL to diagram",
    "DBML to diagram",
    "SQL formatter",
    "AI prompts",
  ]);
  await startPageTools(page).getByRole("link", { name: "SQL formatter" }).click();
  await expect(page).toHaveURL("/tools/sql-formatter");
  await expect(page.getByRole("heading", { level: 1, name: "SQL formatter" })).toBeVisible();
});
