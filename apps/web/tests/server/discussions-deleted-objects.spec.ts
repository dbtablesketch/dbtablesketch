// Discussions whose object was deleted (DS-05) against the real binary: what the panel says of them, how
// they come back with the object, and a first message whose object goes while it is written.
import type { Page } from "@playwright/test";

import { card, clickHeader, header, note } from "../e2e/canvas-behavior-pages";
import {
  askToRestoreVersion,
  confirmRestore,
  openHistoryTab,
  tagCurrentFirst,
  tagVersion,
} from "../e2e/version-pages";
import { shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import {
  onlineShopId,
  onlineShopText,
  openOnlineShop,
  storedDiagram,
  storeOnlineShop,
} from "./diagram-steps";
import { badgeOf } from "./discussion-badge-steps";
import {
  answerField,
  discussedObject,
  discussionRow,
  discussionRows,
  discussionsPanel,
  discussionsTab,
  expectNoAxeViolationsInPanel,
  goBackToList,
  listTab,
  messageShown,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  resolveThroughApi,
  startDiscussionThroughApi,
} from "./discussion-steps";
import { refuseLiveConnections } from "./live-steps";
import { openForMemberAndAdmin, selectTable } from "./presence-steps";
import { expect, test } from "./server-fixture";
import { setPageVisibility } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const users = { kind: "table", id: "users" } as const;
const sales = { kind: "group", id: "sales" } as const;
const reviewNote = { kind: "note", id: "note-review-key" } as const;

const offer = (page: Page) => discussionsPanel(page).locator("[data-discussion-offer]");

/** The shop with all of it in view. */
async function openWholeShop(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await page.keyboard.press("Shift+1");
  await expect(header(page, "users")).toBeInViewport();
}

async function deleteUsers(page: Page): Promise<void> {
  await selectTable(page, "users");
  await page.keyboard.press("Delete");
  await expect(card(page, "users")).toHaveCount(0);
}

type ShopDocument = {
  schema: {
    tables: { group_id: string | null }[];
    groups: { id: string }[];
    notes: { id: string }[];
  };
  layout: { groups: Record<string, unknown>; notes: Record<string, unknown> };
};

/** The shop as a file without the group and the note. */
function shopWithoutThem(): string {
  const shop = JSON.parse(onlineShopText) as ShopDocument;
  shop.schema.groups = shop.schema.groups.filter(({ id }) => id !== sales.id);
  shop.schema.notes = shop.schema.notes.filter(({ id }) => id !== reviewNote.id);
  for (const table of shop.schema.tables) {
    if (table.group_id === sales.id) {
      table.group_id = null;
    }
  }
  delete shop.layout.groups[sales.id];
  delete shop.layout.notes[reviewNote.id];
  return JSON.stringify(shop);
}

/** Saves the whole diagram through the API, as an import that replaces it does. */
async function replaceShop(page: Page, text: string): Promise<void> {
  const { revision } = await storedDiagram(page);
  const stored = await page.request.put(`/api/diagrams/${onlineShopId}?base_revision=${revision}`, {
    data: text,
    headers: { "Content-Type": "application/json" },
  });
  expect(stored.status()).toBe(200);
}

test("DS-05.1 the discussions of a deleted table keep its name, and go on", async ({ page }) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "Who is in here?", users);
  const settled = await startDiscussionThroughApi(page.request, "Settled long ago", users);
  await resolveThroughApi(page.request, settled);
  await openWholeShop(page);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "Who is in here?")).not.toContainText("Deleted");
  await deleteUsers(page);
  // At once, with the name it had here.
  await expect(discussionRow(page, "Who is in here?")).toContainText("Deleted table users");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);

  // And as the server kept it.
  await page.reload();
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "Who is in here?")).toContainText("Deleted table users");
  await openDiscussion(page, "Who is in here?");
  await expect(discussedObject(page)).toHaveText("Deleted table users");
  await expect(panelButton(page, "Show on canvas")).toBeDisabled();
  await expect(panelButton(page, "Show on canvas")).toHaveAccessibleDescription(
    "This table was deleted.",
  );
  await expectNoAxeViolationsInPanel(page, "a discussion of a deleted table");

  await answerField(page).fill("Nobody any more.");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "Nobody any more.")).toBeVisible();
  await panelButton(page, "Resolve").click();
  await expect(discussionsPanel(page)).toContainText("Resolved by Ada Admin");
  await panelButton(page, "Back").click();
  await listTab(page, "Resolved").click();
  await expect(discussionRows(page)).toHaveCount(2);
  await expect(discussionRow(page, "Settled long ago")).toContainText("Deleted table users");
});

test("DS-05.1 DS-05.2 a group and a note that a saved file lacks are deleted, and back with the next one", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "One group?", sales);
  await startDiscussionThroughApi(page.request, "Still true?", reviewNote);
  await openWholeShop(page);
  await openDiscussionsTab(page);
  await expect(badgeOf(page, "sales")).toBeVisible();
  await expect(badgeOf(page, "note-review-key")).toBeVisible();

  await replaceShop(page, shopWithoutThem());
  await expect(discussionRow(page, "One group?")).toContainText("Deleted group Sales");
  await expect(discussionRow(page, "Still true?")).toContainText(
    "Deleted note reviews: one review per user",
  );
  await expect(note(page, "note-review-key")).toHaveCount(0);
  await expect(badgeOf(page, "sales")).toHaveCount(0);
  await expect(badgeOf(page, "note-review-key")).toHaveCount(0);

  await replaceShop(page, onlineShopText);
  await expect(discussionRow(page, "One group?")).not.toContainText("Deleted");
  await expect(discussionRow(page, "Still true?")).not.toContainText("Deleted");
  await expect(badgeOf(page, "sales")).toHaveAccessibleName("Sales, 1 open discussion");
  await expect(badgeOf(page, "note-review-key")).toBeVisible();
});

test("DS-05.2 with Undo and Redo the discussions are back on the table, unread as they were", async ({
  page,
  request,
}) => {
  await shareShopWithMember(page, request, "edit");
  // The first look, before anything is there.
  await openWholeShop(page);
  await openDiscussionsTab(page);
  await startDiscussionThroughApi(request, "Who is in here?", users);
  await setPageVisibility(page, "visible");
  const badgeName = "users, 1 open discussion, 1 unread";
  const row = discussionRow(page, "Who is in here?");
  await expect(badgeOf(page, "users")).toHaveAccessibleName(badgeName);

  await deleteUsers(page);
  await expect(badgeOf(page, "users")).toHaveCount(0);
  await expect(row).toContainText("Deleted table users");
  await expect(row).toContainText("Unread");
  await expect(discussionsTab(page)).toHaveAccessibleName(/1\s*unread$/);

  for (const [keys, isThere] of [
    ["ControlOrMeta+z", true],
    ["ControlOrMeta+Shift+z", false],
    ["ControlOrMeta+z", true],
  ] as const) {
    await page.keyboard.press(keys);
    await expect(card(page, "users")).toHaveCount(isThere ? 1 : 0);
    if (isThere) {
      await expect(badgeOf(page, "users")).toHaveAccessibleName(badgeName);
      await expect(row).not.toContainText("Deleted");
      await expect(row).toContainText("Unread");
    } else {
      await expect(badgeOf(page, "users")).toHaveCount(0);
      await expect(row).toContainText("Deleted table users");
    }
  }
  await openDiscussion(page, "Who is in here?");
  await expect(panelButton(page, "Show on canvas")).toBeEnabled();
});

test("DS-05.2 a restored version brings the discussions back, or shows that the table is deleted", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await startDiscussionThroughApi(page.request, "Who is in here?", users);
  await openWholeShop(page);
  await tagVersion(page, "With users");
  await deleteUsers(page);
  await tagVersion(page, "Without users");

  for (const [versionName, isThere] of [
    ["With users", true],
    ["Without users", false],
  ] as const) {
    await openHistoryTab(page);
    await askToRestoreVersion(page, versionName);
    await tagCurrentFirst(page).uncheck();
    await confirmRestore(page, versionName).click();
    await expect(card(page, "users")).toHaveCount(isThere ? 1 : 0);
    await expect(badgeOf(page, "users")).toHaveCount(isThere ? 1 : 0);
    await openDiscussionsTab(page);
    const row = discussionRow(page, "Who is in here?");
    if (isThere) {
      await expect(row).toContainText("users");
      await expect(row).not.toContainText("Deleted");
    } else {
      await expect(row).toContainText("Deleted table users");
    }
  }
});

test("DS-05.5 a first message whose table somebody else deletes keeps its text and goes to the whole diagram", async ({
  page,
  request,
  browser,
  server,
}) => {
  const { adminPage } = await openForMemberAndAdmin({ page, request, browser, server }, "comment");
  const sentThreads: Record<string, unknown>[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "POST" && sent.url().endsWith("/discussions")) {
      sentThreads.push(sent.postDataJSON() as Record<string, unknown>);
    }
  });
  await selectTable(page, "users");
  await page.keyboard.press("ControlOrMeta+Shift+;");
  await newDiscussionField(page).fill("Who is in here?");
  await deleteUsers(adminPage);
  await expect(discussedObject(page)).toHaveText("Deleted table users");

  const refused = page.waitForResponse(
    (answer) => answer.request().method() === "POST" && answer.url().endsWith("/discussions"),
  );
  await panelButton(page, "Send").click();
  const answer = await refused;
  expect(answer.status()).toBe(422);
  expect(await answer.text()).toContain("anchor_not_found");
  await expect(offer(page)).toContainText(
    "Ada Admin deleted the table users. Discuss the whole diagram?",
  );
  await expect(newDiscussionField(page)).toHaveValue("Who is in here?");
  await expectNoAxeViolationsInPanel(page, "the offer of the whole diagram");

  await panelButton(page, "Discuss the whole diagram").click();
  await expect(messageShown(page, "Who is in here?")).toBeVisible();
  await expect(discussedObject(page)).toHaveText("Whole diagram");
  expect(sentThreads).toHaveLength(2);
  expect(sentThreads[1]).toEqual({ ...sentThreads[0], anchor: { kind: "diagram" } });
  await goBackToList(page);
  await expect(discussionRows(page)).toHaveCount(1);
  await adminPage.context().close();
});

test("DS-05.5 without a live connection the offer says that the saved diagram lacks the object", async ({
  page,
}) => {
  await storeOnlineShop(page);
  await refuseLiveConnections(page);
  await openWholeShop(page);
  await note(page, "note-review-key").click();
  await page.keyboard.press("ControlOrMeta+Shift+;");
  await newDiscussionField(page).fill("Still true?");
  await replaceShop(page, shopWithoutThem());
  await panelButton(page, "Send").click();
  await expect(offer(page)).toContainText(
    /^\s*The saved diagram did not have the note reviews: one review .*Discuss the whole diagram\?/,
  );
  await expect(newDiscussionField(page)).toHaveValue("Still true?");
  await panelButton(page, "Discuss the whole diagram").click();
  await expect(messageShown(page, "Still true?")).toBeVisible();
});

test("DS-05.1 DS-05.5 the preview has a deleted table's discussion, and the offer once a table goes", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await page.goto("/draw/d/online-shop?show=discussions");
  await discussionsTab(page).click();
  await openDiscussion(page, "Do we need this table at all?");
  await expect(discussedObject(page)).toHaveText("Deleted table coupons");
  await expect(panelButton(page, "Show on canvas")).toBeDisabled();
  await goBackToList(page);

  await clickHeader(page, "users");
  await panelButton(page, "New discussion").click();
  await newDiscussionField(page).fill("Who is in here?");
  await expect(discussedObject(page)).toContainText("users");
  await clickHeader(page, "users");
  await page.keyboard.press("Delete");
  await expect(discussedObject(page)).toHaveText("Deleted table users");
  await panelButton(page, "Send").click();
  await expect(offer(page)).toContainText(
    "The table users was deleted. Discuss the whole diagram?",
  );
  await panelButton(page, "Discuss the whole diagram").click();
  await expect(messageShown(page, "Who is in here?")).toBeVisible();
  await expect(discussedObject(page)).toHaveText("Whole diagram");
});
