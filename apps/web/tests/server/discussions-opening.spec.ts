// Every way to the Discussions tab (DS-02.1, DS-02.2) on the server build, in the editor and in the
// design preview, and what is loaded for it (DS-10.6). Nothing is stored here: only Send does that.
import type { Page } from "@playwright/test";

import {
  clickHeader,
  emptyCanvasPoint,
  groupHeaderPoint,
  header,
  note,
  type Side,
  sides,
} from "../e2e/canvas-behavior-pages";
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import { pressOnLayout } from "../e2e/keyboard-layout-events";
import { paletteOptions } from "../e2e/switch-diagram-pages";
import { shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import { openDesignPreview } from "./design-preview-steps";
import { openOnlineShop, openOnlineShopFromServer } from "./diagram-steps";
import {
  discussedObject,
  discussionsAddress,
  discussionsPanel,
  discussionsTab,
  newDiscussionField,
  panelButton,
  rightPanel,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const selectOne = "Select one table, group or note to discuss it.";
const newDiscussionKey = "ControlOrMeta+Shift+;";
const noteId = "note-review-key";
/** The users table of the blog (packages/file-format/fixtures/valid/blog.dbts.json). */
const blogUsers = "01a2291d-7571-7137-9195-a41b879f8eca";

async function openEditor(page: Page, side: Side): Promise<void> {
  if (side === "preview") {
    await setUpThroughApi(page.request);
    await openDesignPreview(page);
    await expect(discussionsTab(page)).toBeVisible();
  } else {
    await openOnlineShopFromServer(page);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.keyboard.press("Shift+1");
  await expect(header(page, "orders")).toBeInViewport();
}

const discussItem = (page: Page) => page.getByRole("menuitem", { name: /^Discuss/ });

async function expectEmptyFieldAbout(page: Page, objectName: string): Promise<void> {
  await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "true");
  await expect(newDiscussionField(page)).toBeFocused();
  await expect(newDiscussionField(page)).toHaveValue("");
  await expect(discussedObject(page)).toContainText(objectName);
}

async function openViewMenu(page: Page): Promise<void> {
  await page
    .getByRole("navigation", { name: "Menu" })
    .getByRole("button", { name: "View" })
    .click();
}

async function rightClickEmptyCanvas(page: Page): Promise<void> {
  const point = await emptyCanvasPoint(page);
  await page.mouse.click(point.x, point.y, { button: "right" });
}

/** Everything the page asks the discussions of a diagram from now on, as "GET /path". */
function recordDiscussionRequests(page: Page): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/") && pathname.includes("/discussions")) {
      requests.push(`${request.method()} ${pathname}`);
    }
  });
  return requests;
}

for (const side of sides) {
  test(`DS-02.1 the menus of a table, a group, a note and the empty canvas open the field about it (${side})`, async ({
    page,
  }) => {
    const requests = recordDiscussionRequests(page);
    await openEditor(page, side);

    await header(page, "orders").click({ button: "right" });
    await discussItem(page).click();
    await expectEmptyFieldAbout(page, "orders");

    const groupPoint = await groupHeaderPoint(page, "sales");
    await page.mouse.click(groupPoint.x, groupPoint.y, { button: "right" });
    await discussItem(page).click();
    await expectEmptyFieldAbout(page, "Sales");

    await note(page, noteId).click({ button: "right" });
    await discussItem(page).click();
    await expectEmptyFieldAbout(page, "reviews: one review per user and product");

    // The note is still selected.
    await rightClickEmptyCanvas(page);
    await expect(discussItem(page)).toHaveText(/^\s*Discuss the diagram/);
    await discussItem(page).click();
    await expectEmptyFieldAbout(page, "Whole diagram");

    expect(requests.filter((request) => !request.startsWith("GET "))).toEqual([]);
  });

  test(`DS-02.1 the shortcut and New discussion are about the selected table, else the diagram (${side})`, async ({
    page,
  }) => {
    await openEditor(page, side);
    await page.keyboard.press(newDiscussionKey);
    await expectEmptyFieldAbout(page, "Whole diagram");

    await clickHeader(page, "orders");
    await page.keyboard.press(newDiscussionKey);
    await expectEmptyFieldAbout(page, "orders");
    // What is typed stays when it is asked for again from inside the field.
    await newDiscussionField(page).fill("Why two totals?");
    await page.keyboard.press(newDiscussionKey);
    await expect(newDiscussionField(page)).toHaveValue("Why two totals?");
    await newDiscussionField(page).fill("");

    await panelButton(page, "Back").click();
    await panelButton(page, "New discussion").click();
    await expectEmptyFieldAbout(page, "orders");
  });

  test(`DS-02.1 with two tables selected Discuss, the shortcut and New discussion are disabled and say why (${side})`, async ({
    page,
  }) => {
    await openEditor(page, side);
    await page.keyboard.press("ControlOrMeta+;");
    await expect(panelButton(page, "New discussion")).toBeEnabled();
    await clickHeader(page, "orders");
    await clickHeader(page, "users", ["Shift"]);

    await expect(panelButton(page, "New discussion")).toBeDisabled();
    await expect(panelButton(page, "New discussion")).toHaveAccessibleDescription(selectOne);

    await header(page, "orders").click({ button: "right" });
    await expect(discussItem(page)).toContainText(selectOne);
    await expect(discussItem(page)).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);

    await page.keyboard.press(newDiscussionKey);
    await expect(page.locator("[data-sonner-toast]")).toContainText(selectOne);
    await expect(newDiscussionField(page)).toHaveCount(0);
  });

  test(`DS-02.2 Ctrl/Cmd+; and View > Discussions open and close the panel (${side})`, async ({
    page,
  }) => {
    await openEditor(page, side);
    await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "false");
    await page.keyboard.press("ControlOrMeta+;");
    await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(panelButton(page, "New discussion")).toBeVisible();

    // Also from a field of the panel itself.
    await panelButton(page, "New discussion").click();
    await expect(newDiscussionField(page)).toBeFocused();
    await page.keyboard.press("ControlOrMeta+;");
    await expect(rightPanel(page)).toHaveCount(0);

    const viewItem = page.getByRole("menuitemcheckbox", { name: "Discussions" });
    await openViewMenu(page);
    await expect(viewItem).not.toBeChecked();
    await viewItem.click();
    await expect(discussionsPanel(page)).toBeVisible();
    await openViewMenu(page);
    await expect(viewItem).toBeChecked();
    await viewItem.click();
    await expect(rightPanel(page)).toHaveCount(0);
  });

  test(`DS-02.2 on a German keyboard Ctrl+; opens the panel and Ctrl+Shift+Ö a new discussion (${side})`, async ({
    page,
  }) => {
    await openEditor(page, side);
    // Shift+, types ; there.
    await pressOnLayout(page, { key: ";", code: "Comma", ctrlKey: true, shiftKey: true });
    await expect(discussionsTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(panelButton(page, "New discussion")).toBeVisible();
    await pressOnLayout(page, { key: ";", code: "Comma", ctrlKey: true, shiftKey: true });
    await expect(rightPanel(page)).toHaveCount(0);
    // The key at the US place of ;
    await pressOnLayout(page, { key: "Ö", code: "Semicolon", ctrlKey: true, shiftKey: true });
    await expectEmptyFieldAbout(page, "Whole diagram");
  });

  test(`DS-02.2 the palette runs both commands and the shortcuts sheet lists them (${side})`, async ({
    page,
  }) => {
    await openEditor(page, side);
    await page.keyboard.press("ControlOrMeta+/");
    const section = page
      .getByRole("dialog", { name: "Keyboard shortcuts" })
      .getByRole("region", { name: "Discussions" });
    await expect(section).toContainText("Show or hide discussions");
    await expect(section).toContainText("New discussion");
    await expect(section).toContainText("Show or hide discussion badges");
    await page.keyboard.press("Escape");
    await expect(section).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.getByRole("combobox").fill("discussion");
    await expect(paletteOptions(page)).toHaveText([
      /Discussions/,
      /New discussion/,
      /Show discussion badges/,
    ]);
    await paletteOptions(page).filter({ hasText: "New discussion" }).click();
    await expectEmptyFieldAbout(page, "Whole diagram");
  });
}

test("DS-10.6 the panel and its Markdown parser are loaded when the tab is first shown", async ({
  page,
}) => {
  const requests = recordDiscussionRequests(page);
  const scripts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (new URL(response.url()).pathname.endsWith(".js")) {
      scripts.push(response.text().catch(() => ""));
    }
  });
  const hasPanel = async () =>
    (await Promise.all(scripts)).some((script) => script.includes("data-discussions-panel"));
  const hasParser = async () =>
    (await Promise.all(scripts)).some((script) => script.includes("thematicBreak"));

  await openOnlineShopFromServer(page);
  await expect(discussionsTab(page)).toBeVisible();
  expect(await hasPanel()).toBe(false);
  expect(await hasParser()).toBe(false);
  // The numbers of the badges and of the tab (DS-03.7).
  await expect.poll(() => requests).toEqual([`GET ${discussionsAddress}/summary`]);

  await discussionsTab(page).click();
  await expect(discussionsPanel(page)).toContainText("No open discussions.");
  expect(await hasPanel()).toBe(true);
  expect(await hasParser()).toBe(true);
});

test("DS-02.1 a panel that did not load says so, and Try again opens what was asked for", async ({
  page,
}) => {
  await openEditor(page, "real");
  await page.route("**/api/auth/session", (route) => route.abort());
  await header(page, "orders").click({ button: "right" });
  await discussItem(page).click();
  await expect(discussionsPanel(page).getByRole("alert")).toHaveText(
    "The discussions could not be loaded.",
  );
  await page.unroute("**/api/auth/session");
  await panelButton(page, "Try again").click();
  await expectEmptyFieldAbout(page, "orders");
});

test("DS-02.1 DS-06.6 with comment a read-only editor has Discuss", async ({ page, request }) => {
  await shareShopWithMember(page, request, "comment");
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await header(page, "orders").click({ button: "right" });
  await discussItem(page).click();
  await expectEmptyFieldAbout(page, "orders");
});

test("DS-06.6 with view the panel opens, and nothing starts a discussion", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "view");
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await header(page, "orders").click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "View docs" })).toBeVisible();
  await expect(discussItem(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press(newDiscussionKey);
  await expect(page.locator("[data-sonner-toast]")).toContainText(
    "Ask for comment access to start a discussion.",
  );
  await page.keyboard.press("ControlOrMeta+;");
  await expect(discussionsPanel(page)).toContainText("You can read discussions here.");
  await expect(panelButton(page, "New discussion")).toHaveCount(0);
});

test("DS-02.1 a diagram of the playground has no discussions, and the keys do nothing", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  const requests = recordDiscussionRequests(page);
  await withoutFileSystemAccess(page);
  await openBlogFromTheList(page, playgroundDiagrams);
  await expect(rightPanel(page).getByRole("tab")).toHaveText([/^Issues/, /^History/]);
  await header(page, blogUsers).click({ button: "right" });
  await expect(page.getByRole("menuitem", { name: "View docs" })).toBeVisible();
  await expect(discussItem(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+;");
  await page.keyboard.press(newDiscussionKey);
  await expect(rightPanel(page).getByRole("tab", { name: "Issues" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(requests).toEqual([]);
});
