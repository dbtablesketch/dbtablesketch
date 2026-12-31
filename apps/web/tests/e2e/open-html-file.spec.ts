// A diagram's HTML file opened from the disk: it goes to the app with the diagram, which no request
// holds (EX-14.2), and where it cannot, its page says what to do and saves the diagram (EX-14.4).
// What is in the file, and that nothing of the diagram runs, is in `export-html-file.spec.ts`.
import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { appOrigin, basePath } from "../../playwright.config";

import { generateDiagram, openDiagramFile, waitForCanvas } from "./canvas-diagrams";
import { watchRequestTexts } from "./diagram-links-pages";
import { exportAs, openFromDisk, openFromDiskOffline, putOnDisk } from "./html-file-pages";
import { expectTablesInStatusBar } from "./import-dialog-pages";
import { isInMemoryUrl } from "./offline-pages";
import { openedDiagramId, withoutIdAndTimes } from "./open-image-pages";

test.use({ viewport: { width: 1600, height: 1000 } });

const appAddress = `${appOrigin}${basePath}/`;
const markerWord = "zebra_marker_5e1c";

const appLink = (filePage: Page) => filePage.getByRole("link");
const saveButton = (filePage: Page) => filePage.getByRole("button", { name: "Save the diagram" });
const opensByItself = (filePage: Page) =>
  filePage.getByText("DBTableSketch opens by itself with the diagram.");
const noNetwork = (filePage: Page) =>
  filePage.getByText("This browser has no network connection, which DBTableSketch needs to open.");

/** Three tables in groups with notes, with the marker word as a name and as a comment. */
function markedDiagram() {
  const generated = generateDiagram(3, { name: "Three tables", groupSize: 2, noteEvery: 1 });
  const diagram = JSON.parse(generated.text) as {
    schema: { tables: { name: string; comment: string }[] };
  };
  diagram.schema.tables[0]!.name = markerWord;
  diagram.schema.tables[1]!.comment = `About ${markerWord}`;
  return { id: generated.id, text: JSON.stringify(diagram) };
}

/** Clicks Save the diagram and gives the file. */
async function saveFromFile(filePage: Page): Promise<{ name: string; bytes: Buffer }> {
  const downloading = filePage.waitForEvent("download");
  await saveButton(filePage).click();
  const download = await downloading;
  return { name: download.suggestedFilename(), bytes: readFileSync(await download.path()) };
}

test("EX-14.2 from the disk the file goes to the app, which has the diagram as a new one, and no request has it", async ({
  page,
  browser,
}, testInfo) => {
  const diagram = markedDiagram();
  await openDiagramFile(page, diagram);
  const html = await exportAs(page, "HTML file");
  const exported = (await exportAs(page, "JSON")).toString("utf8");
  expect(exported).toContain(markerWord);

  // Another person's browser.
  const visitorContext = await browser.newContext();
  const visitor = await visitorContext.newPage();
  const requestTexts = watchRequestTexts(visitor);
  await visitor.goto(putOnDisk(testInfo, html), { waitUntil: "commit" });
  await openedDiagramId(visitor, diagram.id);
  expect(visitor.url().startsWith(appAddress)).toBe(true);
  expect(new URL(visitor.url()).hash).toBe("");
  await waitForCanvas(visitor);
  await expectTablesInStatusBar(visitor, 3);
  await expect(visitor.getByTestId("editor-title")).toHaveText("Three tables");
  await expect(visitor.getByTestId("saved-state")).toHaveText("not saved yet");
  const opened = await exportAs(visitor, "JSON");
  expect(withoutIdAndTimes(opened)).toEqual(withoutIdAndTimes(exported));

  const data = /<template [^>]+>([\w-]+)<\/template>/.exec(html.toString("utf8"))![1]!;
  expect(requestTexts.some((text) => text.startsWith(appAddress))).toBe(true);
  const holdsDiagram = (text: string) =>
    text.includes(markerWord) || text.includes(data.slice(0, 40));
  expect(requestTexts.filter(holdsDiagram)).toEqual([]);
  await visitorContext.close();
});

test("EX-14.2 Back from the app shows the file's page, which does not go on again", async ({
  page,
}, testInfo) => {
  const diagram = markedDiagram();
  await openDiagramFile(page, diagram);
  const html = await exportAs(page, "HTML file");
  const { filePage, fileAddress } = await openFromDiskOffline(page, testInfo, html);
  await expect(noNetwork(filePage)).toBeVisible();
  await page.context().setOffline(false);
  await appLink(filePage).click();
  await openedDiagramId(filePage, diagram.id);
  await expectTablesInStatusBar(filePage, 3);

  await filePage.goBack({ waitUntil: "commit" });
  // The script has run to its end once the link says that it takes the diagram.
  await expect(appLink(filePage)).toHaveText("Open in DBTableSketch");
  await expect(noNetwork(filePage)).toBeHidden();
  await expect(opensByItself(filePage)).toBeHidden();
  await expect(filePage).toHaveURL(fileAddress);
});

test("EX-14.4 a diagram too large for a link stays on its page, and Save the diagram gives the bytes of the JSON export", async ({
  page,
}, testInfo) => {
  await openDiagramFile(page, generateDiagram(2000, { name: "Large shop" }));
  const html = await exportAs(page, "HTML file");
  const exported = await exportAs(page, "JSON");
  const { filePage, fileAddress, requests, refused } = await openFromDisk(page, testInfo, html);
  await expect(filePage.getByRole("heading", { name: "Large shop" })).toBeVisible();
  await expect(filePage.getByText("A database diagram with 2,000 tables")).toBeVisible();
  await expect(
    filePage.getByText("This diagram is too large to open with one click."),
  ).toBeVisible();
  await expect(appLink(filePage)).toHaveText("Open DBTableSketch");
  await expect(appLink(filePage)).toHaveAttribute("href", appAddress);

  const saved = await saveFromFile(filePage);
  expect(saved.name).toBe("large-shop.dbts.json");
  expect(saved.bytes.equals(exported)).toBe(true);
  await expect(opensByItself(filePage)).toBeHidden();
  await expect(filePage).toHaveURL(fileAddress);
  expect(requests.filter((address) => !isInMemoryUrl(address))).toEqual([]);
  expect(await refused()).toEqual([]);
});

test("EX-14.4 without a network the page says so, and saves the diagram all the same", async ({
  page,
}, testInfo) => {
  await openDiagramFile(page, markedDiagram());
  const html = await exportAs(page, "HTML file");
  const exported = await exportAs(page, "JSON");
  const { filePage, fileAddress } = await openFromDiskOffline(page, testInfo, html);
  await expect(filePage.getByRole("heading", { name: "Three tables" })).toBeVisible();
  await expect(filePage.getByText("A database diagram with 3 tables")).toBeVisible();
  await expect(noNetwork(filePage)).toBeVisible();
  await expect(opensByItself(filePage)).toBeHidden();
  const saved = await saveFromFile(filePage);
  expect(saved.name).toBe("three-tables.dbts.json");
  expect(saved.bytes.equals(exported)).toBe(true);
  await expect(filePage).toHaveURL(fileAddress);
});

test("EX-14.4 without JavaScript the page says so and promises nothing it cannot do", async ({
  page,
  browser,
}, testInfo) => {
  await openDiagramFile(page, markedDiagram());
  const fileAddress = putOnDisk(testInfo, await exportAs(page, "HTML file"));
  const context = await browser.newContext({ javaScriptEnabled: false });
  const filePage = await context.newPage();
  await filePage.goto(fileAddress);
  await expect(filePage.getByRole("heading", { name: "Three tables" })).toBeVisible();
  await expect(filePage.getByText("A database diagram with 3 tables")).toBeVisible();
  const reason = filePage.locator("noscript p");
  await expect(reason).toBeVisible();
  await expect(reason).toContainText("Turn JavaScript on, then open this file again.");
  await expect(appLink(filePage)).toHaveText("Open DBTableSketch");
  await expect(appLink(filePage)).toHaveAttribute("href", appAddress);
  await expect(saveButton(filePage)).toBeHidden();
  await expect(noNetwork(filePage)).toBeHidden();
  await expect(opensByItself(filePage)).toBeHidden();
  await context.close();
});

test("EX-14.4 Save the diagram says when the file is damaged", async ({ page }, testInfo) => {
  await openDiagramFile(page, markedDiagram());
  const html = (await exportAs(page, "HTML file")).toString("utf8");
  const cut = html.replace(
    /(<template [^>]+>)([\w-]+)/,
    (_, tag: string, data: string) => tag + data.slice(0, 200),
  );
  expect(cut.length).toBeLessThan(html.length);
  const { filePage } = await openFromDiskOffline(page, testInfo, Buffer.from(cut));
  await saveButton(filePage).click();
  await expect(filePage.getByRole("alert")).toContainText("The diagram could not be saved.");
});
