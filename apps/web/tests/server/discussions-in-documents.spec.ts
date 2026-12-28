// Discussions and the document they are about (DS-01.4, DS-01.5) on the server build, against the real
// binary: a renamed object keeps its discussion, and what is made from a diagram with 5 discussions is
// what it is without them.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

import type { APIRequestContext, Page, TestInfo } from "@playwright/test";

import { groupHeader, header, note } from "../e2e/canvas-behavior-pages";
import { putCursorBehind, showView, wholeCode } from "../e2e/code-mode-pages";
import { downloadEveryFormat } from "../e2e/export-every-format-pages";
import { tagVersion } from "../e2e/version-pages";
import { openCardMenu } from "./dashboard-pages";
import {
  onlineShopId,
  openOnlineShop,
  openOnlineShopFromServer,
  renameDiagram,
  storedDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import {
  discussedObject,
  discussionRow,
  discussionRows,
  openDiscussion,
  openDiscussionsTab,
  resolveThroughApi,
  startDiscussionThroughApi,
  storedDiscussionIds,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const diagramAddress = `/api/diagrams/${onlineShopId}`;
const discussedWord = "Zanzibar";

/** Starts 5 discussions, one about each kind of object and one of them resolved. */
async function startFiveDiscussions(request: APIRequestContext): Promise<void> {
  for (const anchor of [
    { kind: "diagram" },
    { kind: "table", id: "orders" },
    { kind: "group", id: "sales" },
    { kind: "note", id: "note-ungrouped" },
  ] as const) {
    await startDiscussionThroughApi(request, `${discussedWord} and a ${anchor.kind}`, anchor);
  }
  const threadId = await startDiscussionThroughApi(request, `${discussedWord} is done`);
  await resolveThroughApi(request, threadId);
}

/** Opens the shop again with its discussions in the panel, so the editor has read them. */
async function openShopWithDiscussions(page: Page, diagramName?: string): Promise<void> {
  await openOnlineShop(page, diagramName);
  await openDiscussionsTab(page);
  await expect(discussionRows(page)).toHaveCount(4);
}

const renamedObjects = [
  { anchor: { kind: "table", id: "archived_orders" }, text: "Is the table right?" },
  { anchor: { kind: "group", id: "sales" }, text: "Is the group right?" },
  { anchor: { kind: "note", id: "note-ungrouped" }, text: "Is the note right?" },
] as const;

/** Starts a discussion about each object that gets another name; answers the ids the server lists. */
async function discussRenamedObjects(page: Page): Promise<string[]> {
  for (const { anchor, text } of renamedObjects) {
    await startDiscussionThroughApi(page.request, text, anchor);
  }
  return storedDiscussionIds(page.request);
}

/** Expects every discussion in the list and open under the new name of its object. */
async function expectNewNames(page: Page, newNames: readonly string[]): Promise<void> {
  await openDiscussionsTab(page);
  for (const [position, { text }] of renamedObjects.entries()) {
    await expect(discussionRow(page, text)).toContainText(newNames[position]!);
  }
  await openDiscussion(page, renamedObjects[1].text);
  await expect(discussedObject(page)).toContainText(newNames[1]!);
}

test("DS-01.4 a table, a group and a note renamed on the canvas keep their discussions", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShopFromServer(page);
  const idsBefore = await discussRenamedObjects(page);
  await page.keyboard.press("Shift+1");
  // In its middle: with the whole diagram in view a header is only a few pixels high.
  await header(page, "archived_orders").click();
  await page.getByRole("tab", { name: "Inspector" }).click();
  const tableName = page
    .getByRole("tabpanel", { name: "Inspector" })
    .getByRole("textbox", { name: "Name", exact: true });
  await expect(tableName).toHaveValue("archived_orders");
  await tableName.fill("old_orders");
  await tableName.press("Tab");

  await groupHeader(page, "sales").focus();
  await page.keyboard.press("F2");
  const groupName = page
    .locator('[data-group-region="sales"]')
    .getByRole("textbox", { name: "Group name" });
  await groupName.fill("Checkout");
  await groupName.press("Enter");
  await expect(groupHeader(page, "sales")).toContainText("Checkout");

  await note(page, "note-ungrouped").focus();
  await page.keyboard.press("Enter");
  const noteText = page.getByRole("textbox", { name: "Note text" });
  await noteText.fill("On their own\nTables in no group.");
  await noteText.press("Escape");
  await expect(noteText).toHaveCount(0);

  await expectNewNames(page, ["old_orders", "Checkout", "On their own"]);
  expect(await storedDiscussionIds(page.request)).toEqual(idsBefore);
});

test("DS-01.4 a table, a group and a note renamed in the code keep their discussions", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  const idsBefore = await discussRenamedObjects(page);
  await showView(page, "Code");
  for (const { found, oldEnd, newEnd } of [
    { found: "\nTable archived_orders", oldEnd: "archived_orders", newEnd: "old_orders" },
    { found: "\nTableGroup Sales", oldEnd: "Sales", newEnd: "Checkout" },
    { found: "Tables in no group", oldEnd: "no group", newEnd: "none" },
  ]) {
    await putCursorBehind(page, found);
    for (let count = 0; count < oldEnd.length; count += 1) {
      await page.keyboard.press("Backspace");
    }
    await page.keyboard.type(newEnd);
    const renamed = found.slice(0, -oldEnd.length) + newEnd;
    await expect.poll(() => wholeCode(page)).toContain(renamed);
  }
  await expectNewNames(page, ["old_orders", "Checkout", "Tables in none"]);
  expect(await storedDiscussionIds(page.request)).toEqual(idsBefore);

  // The server has the new names too, and a reload shows them.
  await openOnlineShop(page);
  await expectNewNames(page, ["old_orders", "Checkout", "Tables in none"]);
});

/**
 * What a file says apart from the time it was made. Every format is compared byte for byte but the zips:
 * their entries have the time of the export in their headers and at the start of their names. The PDF
 * data dictionary has only the day on its cover, and the other files no time at all.
 */
function withoutExportTime(testInfo: TestInfo, formatLabel: string, bytes: Buffer): string {
  if (bytes.subarray(0, 2).toString("latin1") !== "PK") {
    return bytes.toString("latin1");
  }
  const zipPath = testInfo.outputPath(`${formatLabel.replaceAll(" ", "-")}.zip`);
  writeFileSync(zipPath, bytes);
  const readZip = (option: string) =>
    execFileSync("unzip", [option, zipPath], { encoding: "utf8" });
  const entryNames = readZip("-Z1").replaceAll(/^database\/migrations\/[\d_]+/gm, "");
  return `${entryNames}\n${readZip("-p")}`;
}

test("DS-01.5 with 5 discussions every export is the same file as without them", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await openOnlineShopFromServer(page);
  const documentBefore = await (await page.request.get(diagramAddress)).text();
  const filesBefore = await downloadEveryFormat(page);
  await startFiveDiscussions(page.request);

  await openShopWithDiscussions(page);
  const filesAfter = await downloadEveryFormat(page);
  expect([...filesAfter.keys()]).toEqual([...filesBefore.keys()]);
  for (const [formatLabel, fileBefore] of filesBefore) {
    const contentBefore = withoutExportTime(testInfo, formatLabel, fileBefore);
    const contentAfter = withoutExportTime(testInfo, formatLabel, filesAfter.get(formatLabel)!);
    // Not `toBe`, which would print both files.
    expect(contentAfter === contentBefore, `${formatLabel} is the same`).toBe(true);
    expect(contentAfter.includes(discussedWord), formatLabel).toBe(false);
  }
  expect(await (await page.request.get(diagramAddress)).text()).toBe(documentBefore);
});

/** Makes a copy from the card's menu and answers the id of the new diagram. */
async function makeCopy(page: Page): Promise<string> {
  await page.goto("/");
  await openCardMenu(page, onlineShopId);
  await page.getByRole("menuitem", { name: "Make a copy" }).click();
  const dialog = page.getByRole("dialog", { name: "Make a copy" });
  const creating = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === "/api/diagrams",
  );
  await dialog.getByRole("button", { name: "Make a copy" }).click();
  const created = await creating;
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Copy made and saved", { exact: true })).toBeVisible();
  return id;
}

/**
 * The lines of a stored document in alphabetical order, with one word for every id and one for every
 * time: each copy has ids of its own, and what is stored by id comes in their order.
 */
async function linesWithoutIds(page: Page, address: string): Promise<string[]> {
  const answer = await page.request.get(address);
  expect(answer.status()).toBe(200);
  const { document } = (await answer.json()) as { document: unknown };
  return JSON.stringify(document, null, 2)
    .replaceAll(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, "an-id")
    .replaceAll(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "a-time")
    .split("\n")
    .map((line) => line.replace(/,$/, ""))
    .sort();
}

test("DS-01.5 a tagged version and a copy of a diagram with 5 discussions have none of them", async ({
  page,
}) => {
  await openOnlineShopFromServer(page);
  await tagVersion(page, "Before");
  const copyBefore = await makeCopy(page);
  await startFiveDiscussions(page.request);

  await openShopWithDiscussions(page);
  await tagVersion(page, "After");
  const copyAfter = await makeCopy(page);
  expect(copyAfter).not.toBe(copyBefore);

  const versionsAnswer = await page.request.get(`${diagramAddress}/versions`);
  const versions = (await versionsAnswer.json()) as { version_id: string; name: string }[];
  const versionAddress = (versionName: string) =>
    `${diagramAddress}/versions/${versions.find(({ name }) => name === versionName)?.version_id}`;
  expect(await linesWithoutIds(page, versionAddress("After"))).toEqual(
    await linesWithoutIds(page, versionAddress("Before")),
  );
  expect(await linesWithoutIds(page, `/api/diagrams/${copyAfter}`)).toEqual(
    await linesWithoutIds(page, `/api/diagrams/${copyBefore}`),
  );
  for (const status of ["open", "resolved"]) {
    const listed = await page.request.get(
      `/api/diagrams/${copyAfter}/discussions?status=${status}`,
    );
    expect(await listed.json()).toMatchObject({ threads: [] });
  }
});

/**
 * Renames the open diagram, waits until the pictures of that revision are stored, and answers them. The
 * name is in neither, so two renames give the same pictures.
 */
async function picturesAfterRename(
  page: Page,
  diagramName: string,
  shareId: string,
): Promise<Record<"thumbnail" | "shareImage", Buffer>> {
  const storedPictures: string[] = [];
  page.on("response", (response) => {
    const { pathname, searchParams } = new URL(response.url());
    if (response.request().method() === "PUT" && response.ok()) {
      storedPictures.push(`${pathname} ${searchParams.get("revision")}`);
    }
  });
  await renameDiagram(page, diagramName);
  await expect.poll(async () => (await storedDiagram(page)).name).toBe(diagramName);
  const { revision } = await storedDiagram(page);
  await expect
    .poll(() => storedPictures)
    .toEqual(
      expect.arrayContaining([
        `${diagramAddress}/thumbnail ${revision}`,
        `${diagramAddress}/share-image ${revision}`,
      ]),
    );
  const readPicture = async (address: string) => {
    const answer = await page.request.get(address);
    expect(answer.status(), address).toBe(200);
    return answer.body();
  };
  return {
    thumbnail: await readPicture(`${diagramAddress}/thumbnail`),
    shareImage: await readPicture(`/api/shared/${shareId}/image.png`),
  };
}

test("DS-01.5 the thumbnail and the share image are the same bytes with 5 discussions", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await storeOnlineShop(page);
  const shareId = await shareOnlineShop(page.request);
  await openOnlineShop(page);
  const before = await picturesAfterRename(page, "Corner shop", shareId);
  await startFiveDiscussions(page.request);

  await openShopWithDiscussions(page, "Corner shop");
  const after = await picturesAfterRename(page, "Village shop", shareId);
  expect(after.thumbnail.equals(before.thumbnail), "the thumbnail").toBe(true);
  expect(after.shareImage.equals(before.shareImage), "the share image").toBe(true);
});
