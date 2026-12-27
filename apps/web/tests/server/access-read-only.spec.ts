// The editor for each level a person can have on a diagram (TM-03.4), against the real binary. The
// page is a member of the shop's team; `request` is the team's owner. The design preview runs the
// same steps in tests/e2e/access-read-only-preview.spec.ts.
import type { APIRequestContext, Page } from "@playwright/test";

import { chooseFileMenuItem } from "../e2e/diagram-files";
import { accessChoice, publicBadge, shareButton } from "../e2e/manage-access-pages";
import {
  cannotChange,
  expectCanvasCannotBeEdited,
  expectCodeCannotBeTyped,
  expectFileMenuOnlyReads,
  expectHistoryOnlyReads,
  expectLevelBadge,
  levelBadge,
} from "../e2e/read-only-editor-pages";
import { expectNoAxeViolationsInBothThemes } from "../e2e/shared-view-pages";
import { expectVersionCanBeLookedAt } from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import {
  isOnlineShopSave,
  onlineShopId,
  openOnlineShop,
  renameDiagram,
  storedDiagram,
} from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility, setVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

/** Every request from now on that would change something on the server. */
function recordChanges(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && !["GET", "HEAD"].includes(request.method())) {
      sent.push(`${request.method()} ${pathname}`);
    }
  });
  return sent;
}

async function tagFirstDraft(owner: APIRequestContext): Promise<string> {
  const tagged = await owner.post(`/api/diagrams/${onlineShopId}/versions`, {
    data: { name: "First draft", note: "", revision: 1 },
  });
  expect(tagged.status()).toBe(201);
  return ((await tagged.json()) as { version_id: string }).version_id;
}

const settingsDialog = (page: Page) => page.getByRole("dialog", { name: "Diagram settings" });

for (const [level, words] of [
  ["view", "View only"],
  ["comment", "Can comment"],
] as const) {
  test(`TM-03.4 with ${level} the editor is read-only and nothing is sent`, async ({
    page,
    request,
  }) => {
    await shareShopWithMember(page, request, level);
    await tagFirstDraft(request);
    const changes = recordChanges(page);
    await openOnlineShop(page);
    await expectLevelBadge(page, words);
    await expect(page.getByTestId("saved-state")).not.toHaveRole("button");
    await expect(page.getByTestId("read-only-banner")).toHaveCount(0);

    await expectVersionCanBeLookedAt(page, "orders");
    await expectCanvasCannotBeEdited(page);
    await expectFileMenuOnlyReads(page);
    await expectHistoryOnlyReads(page, "First draft");
    await expectCodeCannotBeTyped(page);
    // A hidden tab saves at once when it has something to save.
    await setPageVisibility(page, "hidden");
    await setPageVisibility(page, "visible");

    expect(changes).toEqual([]);
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
    await expectNoAxeViolationsInBothThemes(page, `the editor with ${level}`);
  });

  test(`TM-03.4 with ${level} Docs, Export and Make a copy work`, async ({ page, request }) => {
    await shareShopWithMember(page, request, level);
    await openOnlineShop(page);

    await page.keyboard.press("ControlOrMeta+e");
    const exportDialog = page.getByRole("dialog", { name: /Export/ });
    await expect(exportDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(exportDialog).toHaveCount(0);

    await page.getByRole("banner").getByRole("link", { name: "Docs" }).click();
    await expect(page).toHaveURL(`/d/${onlineShopId}/docs`);
    await page.goBack();
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");

    await chooseFileMenuItem(page, "Make a copy");
    await page
      .getByRole("dialog", { name: "Make a copy" })
      .getByRole("button", { name: "Make a copy" })
      .click();
    await expect(page.getByTestId("editor-title")).toHaveText("Copy of Online shop");
    // The copy is the person's own.
    await expect(levelBadge(page)).toHaveCount(0);
    await expect(shareButton(page)).toBeVisible();
    expect(await storedDiagram(page)).toEqual({ revision: 1, name: "Online shop" });
  });
}

test("TM-03.4 with view a public diagram has its badge beside View only, and neither opens anything", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await setVisibility(request, "public");
  await openOnlineShop(page);
  await expectLevelBadge(page, "View only");
  await expect(page.getByRole("banner").getByRole("img", { name: "Public diagram" })).toBeVisible();
  await expect(publicBadge(page)).toHaveCount(0);
  await shareButton(page).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Copy link", "Copy as Markdown", "Embed"]);
});

test("TM-03.4 VH-04.1 with view a version's page cannot restore it, and the editor says why", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  const versionId = await tagFirstDraft(request);
  await page.goto(`/d/${onlineShopId}?restore=${versionId}`);
  await expect(page.getByText("The version was not restored", { exact: true })).toBeVisible();
  await expect(page.locator("[data-sonner-toast]")).toContainText(cannotChange);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await storedDiagram(page)).revision).toBe(1);
});

test("TM-03.4 with edit the diagram is saved, and who can open it is not offered", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "edit");
  await openOnlineShop(page);
  await expect(levelBadge(page)).toHaveCount(0);

  await shareButton(page).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Copy link", "Copy as Markdown", "Embed"]);
  await expect(
    page.getByText("Somebody who manages its access can make it public.", { exact: false }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await chooseFileMenuItem(page, "Diagram settings");
  await expect(settingsDialog(page)).toBeVisible();
  await expect(accessChoice(page, "Private")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(settingsDialog(page)).toHaveCount(0);

  await renameDiagram(page, "Corner shop");
  const saving = page.waitForResponse(isOnlineShopSave);
  await page.keyboard.press("ControlOrMeta+s");
  expect((await saving).status()).toBe(200);
  expect(await storedDiagram(page)).toEqual({ revision: 2, name: "Corner shop" });
});

test("TM-03.4 with admin Manage access and the visibility are offered", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "admin");
  await openOnlineShop(page);
  await expect(levelBadge(page)).toHaveCount(0);
  await shareButton(page).click();
  await expect(page.getByRole("menuitem", { name: "Manage access" })).toBeVisible();
  await page.keyboard.press("Escape");
  await chooseFileMenuItem(page, "Diagram settings");
  await expect(accessChoice(page, "Private")).toBeChecked();
});
