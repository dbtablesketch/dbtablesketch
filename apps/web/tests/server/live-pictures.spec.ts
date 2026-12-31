// The thumbnail and the share image of a diagram that several people change (RT-07.8), against the
// real binary: the last one to change something sends them, 10 seconds after that. The pages' clocks
// are the tests', so nobody waits.
import type { Browser, Page, Request } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";
import { tableCount } from "../e2e/canvas-behavior-pages";
import { publicBadge } from "../e2e/manage-access-pages";
import { shareShopWithMember } from "./access-steps";
import { admin, member, signInPage } from "./account-steps";
import { goBackThroughTheLogo } from "./dashboard-pages";
import { onlineShopId, onlineShopText, openOnlineShop, storedDiagram } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { setVisibility } from "./sharing-steps";
import { makeTeamOfThree } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const quietMilliseconds = 10_000;
/** So many quiet times are longer than any wait for a picture. */
const quietTimesOfEveryWait = 7;
/** Longer than the shop's pictures take to be drawn, in the time of the machine. */
const drawingMilliseconds = 500;

type Picture = "thumbnail" | "share-image";
type Upload = { picture: Picture; revision: number };

/** Every thumbnail and share image the page sends from now on. */
function recordPictures(page: Page): Upload[] {
  const uploads: Upload[] = [];
  page.on("request", (request: Request) => {
    const { pathname, searchParams } = new URL(request.url());
    const [, picture] =
      new RegExp(`^/api/diagrams/${onlineShopId}/(thumbnail|share-image)$`).exec(pathname) ?? [];
    if (request.method() === "PUT" && picture !== undefined) {
      uploads.push({ picture: picture as Picture, revision: Number(searchParams.get("revision")) });
    }
  });
  return uploads;
}

const countOf = (uploads: readonly Upload[], picture: Picture) =>
  uploads.filter((upload) => upload.picture === picture).length;

type Editor = { page: Page; uploads: Upload[] };

/** Opens the shop in the page, whose clock is the test's from now on. */
async function openEditor(page: Page): Promise<Editor> {
  await page.clock.install();
  const uploads = recordPictures(page);
  await openOnlineShop(page);
  return { page, uploads };
}

async function pageOf(
  browser: Browser,
  origin: string,
  person: { email: string; password: string },
): Promise<Page> {
  const context = await browser.newContext({
    baseURL: origin,
    storageState: answeredStorageState(origin),
    viewport: { width: 1600, height: 1000 },
  });
  const page = await context.newPage();
  await signInPage(page, person);
  return page;
}

/** Adds a table, and waits until everybody has it. */
async function addTable(editor: Editor, everybody: Editor[], tableTotal: number): Promise<void> {
  await editor.page
    .getByRole("toolbar", { name: "Canvas tools" })
    .getByRole("button", { name: "Table", exact: true })
    .click();
  for (const { page } of everybody) {
    await expect(tableCount(page)).toContainText(new RegExp(`(^|\\D)${tableTotal} tables`));
  }
  await editor.page.keyboard.press("Escape");
}

/** A member and the admin with the shop open, who have both changed something. */
async function openForTwo(
  page: Page,
  request: Parameters<typeof shareShopWithMember>[1],
  browser: Browser,
  origin: string,
): Promise<{ memberEditor: Editor; adminEditor: Editor }> {
  await shareShopWithMember(page, request, "edit");
  await setVisibility(request, "public");
  const memberEditor = await openEditor(page);
  const adminEditor = await openEditor(await pageOf(browser, origin, admin));
  const everybody = [memberEditor, adminEditor];
  await addTable(memberEditor, everybody, 18);
  await addTable(adminEditor, everybody, 19);
  await sendEverything(adminEditor);
  expect(memberEditor.uploads).toEqual([]);
  return { memberEditor, adminEditor };
}

/**
 * Lets every wait for a picture pass, in steps: a picture is given up 60 seconds after it was begun
 * (PF-04.4), so one jump of the clock over all of it would give up each picture it begins, also one
 * that nobody should have begun.
 */
async function letEveryWaitPass(page: Page): Promise<void> {
  for (let step = 0; step < quietTimesOfEveryWait; step += 1) {
    await page.clock.runFor(quietMilliseconds);
    await page.waitForTimeout(drawingMilliseconds);
  }
}

/** Lets every picture that waits go out, and forgets those. */
async function sendEverything({ page, uploads }: Editor): Promise<void> {
  await letEveryWaitPass(page);
  await expect.poll(() => countOf(uploads, "thumbnail")).toBeGreaterThan(0);
  await expect.poll(() => countOf(uploads, "share-image")).toBeGreaterThan(0);
  uploads.length = 0;
}

test("RT-07.8 for changes by three people the last one sends one thumbnail and one share image", async ({
  page,
  request,
  browser,
  server,
}) => {
  // Three editors and every wait of theirs take 25 seconds, and longer on a slow runner.
  test.setTimeout(60_000);
  const teamId = await makeTeamOfThree(page, request);
  // Everyone in the team has edit on it.
  const created = await request.post(`/api/diagrams?team_id=${teamId}`, {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  await setVisibility(request, "public");
  const first = await openEditor(page);
  const second = await openEditor(await pageOf(browser, server.origin, admin));
  const third = await openEditor(await pageOf(browser, server.origin, member));
  const everybody = [first, second, third];

  // Each knows of the others from the start, so the first one to change something waits too.
  await addTable(first, everybody, 18);
  await addTable(second, everybody, 19);
  await sendEverything(second);
  expect(first.uploads).toEqual([]);

  await addTable(first, everybody, 20);
  await addTable(second, everybody, 21);
  await addTable(third, everybody, 22);
  await letEveryWaitPass(first.page);
  await letEveryWaitPass(second.page);
  await third.page.clock.runFor(quietMilliseconds);
  const { revision } = await storedDiagram(page);
  await expect.poll(() => third.uploads.length).toBe(2);
  expect(third.uploads).toContainEqual({ picture: "thumbnail", revision });
  expect(third.uploads).toContainEqual({ picture: "share-image", revision });
  await letEveryWaitPass(third.page);
  expect(third.uploads).toHaveLength(2);
  expect(first.uploads).toEqual([]);
  expect(second.uploads).toEqual([]);

  await second.page.context().close();
  await third.page.context().close();
});

test("RT-07.8 whoever changed something last and leaves the editor sends the pictures at once", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { memberEditor, adminEditor } = await openForTwo(page, request, browser, server.origin);
  await addTable(memberEditor, [memberEditor, adminEditor], 20);
  await goBackThroughTheLogo(page);
  const { revision } = await storedDiagram(page);
  await expect.poll(() => memberEditor.uploads.length).toBe(2);
  expect(memberEditor.uploads).toContainEqual({ picture: "thumbnail", revision });
  expect(memberEditor.uploads).toContainEqual({ picture: "share-image", revision });
  expect(adminEditor.uploads).toEqual([]);
  await adminEditor.page.context().close();
});

test("RT-07.8 after somebody closed the tab too soon, the next change sends the pictures", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { memberEditor, adminEditor } = await openForTwo(page, request, browser, server.origin);
  const everybody = [memberEditor, adminEditor];
  await addTable(adminEditor, everybody, 20);
  await expect(adminEditor.page.getByTestId("saved-state")).toHaveText(/^saved /);
  await adminEditor.page.context().close();
  expect(adminEditor.uploads).toEqual([]);
  // Nobody takes the turn of somebody who is gone.
  await letEveryWaitPass(page);
  expect(memberEditor.uploads).toEqual([]);

  await addTable(memberEditor, [memberEditor], 21);
  await page.clock.runFor(quietMilliseconds);
  const { revision } = await storedDiagram(page);
  await expect.poll(() => memberEditor.uploads.length).toBe(2);
  expect(memberEditor.uploads).toContainEqual({ picture: "thumbnail", revision });
  expect(memberEditor.uploads).toContainEqual({ picture: "share-image", revision });
});

test("RT-07.8 a diagram that becomes private within the 10 seconds has no share image made", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { memberEditor, adminEditor } = await openForTwo(page, request, browser, server.origin);
  await expect(publicBadge(adminEditor.page)).toBeVisible();
  await addTable(adminEditor, [memberEditor, adminEditor], 20);
  await setVisibility(request, "private");
  await expect(publicBadge(adminEditor.page)).toHaveCount(0);
  // The thumbnail's own wait of 60 seconds since the last one comes on top (DM-01.6).
  await letEveryWaitPass(adminEditor.page);
  await expect.poll(() => countOf(adminEditor.uploads, "thumbnail")).toBe(1);
  expect(countOf(adminEditor.uploads, "share-image")).toBe(0);
  await adminEditor.page.context().close();
});
