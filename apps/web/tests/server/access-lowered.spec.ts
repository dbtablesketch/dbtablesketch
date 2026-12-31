// A person whose access ends while they have unsaved changes (TM-03.5), against the real binary. The
// page is a member of the shop's team; `request` is the team's owner, who changes the level.
import type { Page } from "@playwright/test";

import { accessEndedBanner, endedSentences } from "../e2e/access-ended-pages";
import { chooseFileMenuItem } from "../e2e/diagram-files";
import { shareButton } from "../e2e/manage-access-pages";
import { expectLevelBadge, levelBadge } from "../e2e/read-only-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { grantLevel, removeLevel, shareShopWithMember } from "./access-steps";
import {
  isOnlineShopSave,
  onlineShopId,
  openOnlineShop,
  renameDiagram,
  storedDiagram,
} from "./diagram-steps";
import { refuseLiveConnections } from "./live-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility } from "./sharing-steps";

// Saving whole diagrams, which is left where there is no live connection (RT-07.7).
test.beforeEach(({ page }) => refuseLiveConnections(page));

test.use({ viewport: { width: 1600, height: 1000 } });

/** Longer than autosave's quiet wait (one second, PG-17.1), for a check that nothing was sent. */
const longerThanAutosaveMilliseconds = 2500;

/** Renames the shop, whose autosave the server refuses with the status. */
async function renameAndBeRefused(page: Page, status: 403 | 404): Promise<void> {
  const refusedSave = page.waitForResponse(isOnlineShopSave);
  await renameDiagram(page, "Corner shop");
  expect((await refusedSave).status()).toBe(status);
}

/** Every save of the online shop the page sends from now on. */
function recordSaves(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "PUT" && request.url().includes(`/api/diagrams/${onlineShopId}?`)) {
      sent.push(request.url());
    }
  });
  return sent;
}

/** The changes stay on screen, nothing changes them and nothing is sent again. */
async function expectKeptAndReadOnly(page: Page): Promise<void> {
  const saves = recordSaves(page);
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");
  const status = page.getByTestId("saved-state");
  await expect(status).toHaveText("not saved");
  await expect(status).not.toHaveRole("button");
  const tools = page.getByRole("toolbar", { name: "Canvas tools" });
  // Whoever may comment may put a thread on the canvas (DS-11.4), which changes nothing in the diagram.
  for (const tool of await tools.locator("button:not([data-thread-tool])").all()) {
    await expect(tool).toBeDisabled();
  }
  await page.keyboard.press("ControlOrMeta+s");
  await setPageVisibility(page, "hidden");
  await setPageVisibility(page, "visible");
  await page.waitForTimeout(longerThanAutosaveMilliseconds);
  expect(saves).toEqual([]);
}

async function saveAsCopy(page: Page): Promise<void> {
  await accessEndedBanner(page).getByRole("button", { name: "Save as a copy" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Copy of Corner shop");
  await expect(page).not.toHaveURL(new RegExp(`/d/${onlineShopId}$`));
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await expect(accessEndedBanner(page)).toHaveCount(0);
  await expect(levelBadge(page)).toHaveCount(0);
  // The copy is the person's own, in Personal.
  const copyId = new URL(page.url()).pathname.split("/").pop() ?? "";
  const ownDiagrams = await page.request.get("/api/diagrams");
  expect(await ownDiagrams.json()).toMatchObject([
    { id: copyId, name: "Copy of Corner shop", access: "admin" },
  ]);
}

for (const [level, words] of [
  ["view", "View only"],
  ["comment", "Can comment"],
] as const) {
  test(`TM-03.5 lowered to ${level}, the save is refused and the changes can be kept`, async ({
    page,
    request,
  }) => {
    const memberId = await shareShopWithMember(page, request, "edit");
    await openOnlineShop(page);
    await grantLevel(request, memberId, level);
    await renameAndBeRefused(page, 403);

    await expect(accessEndedBanner(page)).toContainText(endedSentences.lowered);
    await expectLevelBadge(page, words);
    await expectKeptAndReadOnly(page);
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
    await expectNoAxeViolationsInBothThemes(page, `the editor lowered to ${level}`);

    await accessEndedBanner(page).getByRole("button", { name: "Export" }).click();
    await expect(page.getByRole("dialog", { name: /Export/ })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await saveAsCopy(page);
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
  });
}

test("TM-03.5 with no level left the save answers 404 and the changes can be kept", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  await removeLevel(request, memberId);
  await renameAndBeRefused(page, 404);

  await expect(accessEndedBanner(page)).toContainText(endedSentences.gone);
  await expect(levelBadge(page)).toHaveCount(0);
  await expect(shareButton(page)).toHaveCount(0);
  await expectKeptAndReadOnly(page);

  await accessEndedBanner(page).getByRole("button", { name: "Export" }).click();
  await expect(page.getByRole("dialog", { name: /Export/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await saveAsCopy(page);
  const stored = await request.get(`/api/diagrams/${onlineShopId}`);
  expect(await stored.json()).toMatchObject({ revision: 1, document: { name: "Online shop" } });
});

test("TM-03.5 File > Make a copy keeps the changes too, and leaving asks first", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  await grantLevel(request, memberId, "view");
  await renameAndBeRefused(page, 403);
  await expect(accessEndedBanner(page)).toBeVisible();

  await page.getByRole("link", { name: "Back to your diagrams" }).click();
  const question = page.getByRole("dialog");
  await expect(question.getByRole("button", { name: "Don't save" })).toBeVisible();
  await expect(question.getByRole("button", { name: "Save", exact: true })).toHaveCount(0);
  await question.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByTestId("editor-title")).toHaveText("Corner shop");

  await chooseFileMenuItem(page, "Make a copy");
  await expect(
    page.getByRole("dialog", { name: "Make a copy" }).getByRole("button", { name: "Make a copy" }),
  ).toBeEnabled();
});
