// The whole way of a discussion against the real binary (DS-02, DS-04, DS-06): a guest asks about a
// table, the owner answers and resolves, and the guest opens it again.
import { header } from "../e2e/canvas-behavior-pages";
import { makeGuest } from "./access-steps";
import { admin, openSignUpThroughApi } from "./account-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import {
  answerField,
  discussedObject,
  discussionRow,
  discussionRows,
  discussionsPanel,
  listTab,
  messageShown,
  messagesShown,
  newDiscussionField,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  storedDiscussionIds,
  storedStatus,
  storedTexts,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage, setPageVisibility } from "./sharing-steps";
import { cleo, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

test("DS-02.1 DS-04.1 DS-06.2 a guest asks about a table, the owner answers and resolves, and the guest reopens", async ({
  page,
  browser,
  server,
}) => {
  await storeOnlineShop(page);
  await openSignUpThroughApi(page.request, true);
  const guest = await openVisitorPage(browser, server.origin);
  await signUpInPage(guest, cleo);
  await makeGuest(page.request, guest, onlineShopId, "comment");

  await openOnlineShop(guest);
  await guest.emulateMedia({ reducedMotion: "reduce" });
  await guest.keyboard.press("Shift+1");
  await header(guest, "orders").click({ button: "right" });
  await guest.getByRole("menuitem", { name: /^Discuss/ }).click();
  await expect(discussedObject(guest)).toContainText("orders");
  await newDiscussionField(guest).fill("Why two totals?");
  await panelButton(guest, "Send").click();
  await expect(messageShown(guest, "Why two totals?")).toContainText(cleo.name);
  const [threadId = ""] = await storedDiscussionIds(page.request);

  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await expect(discussionRow(page, "Why two totals?")).toContainText("orders");
  await openDiscussion(page, "Why two totals?");
  await answerField(page).fill("One is a copy.");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "One is a copy.")).toBeVisible();
  await panelButton(page, "Resolve").click();
  await expect(discussionsPanel(page)).toContainText(`Resolved by ${admin.name}`);

  // The guest comes back to the page.
  await setPageVisibility(guest, "visible");
  await expect(messageShown(guest, "One is a copy.")).toContainText(admin.name);
  await expect(discussionsPanel(guest)).toContainText(`Resolved by ${admin.name}`);
  await panelButton(guest, "Back").click();
  await expect(discussionRows(guest)).toHaveCount(0);
  await listTab(guest, "Resolved").click();
  await openDiscussion(guest, "Why two totals?");
  await panelButton(guest, "Reopen").click();
  await expect(panelButton(guest, "Resolve")).toBeVisible();
  expect(await storedStatus(page.request, threadId)).toBe("open");

  await setPageVisibility(page, "visible");
  await expect(panelButton(page, "Resolve")).toBeVisible();
  await expect(messagesShown(page)).toHaveCount(2);
  expect(await storedTexts(page.request, threadId)).toEqual(["Why two totals?", "One is a copy."]);
  await guest.context().close();
});
