// The Proposals tab in the design preview (PR-02): the list and the head of one proposal, on made-up
// proposals. The static build has none of it, so these run on the build for a server.
import type { Page } from "@playwright/test";

import { attackTexts } from "../../src/lib/features/discussions/message-text/attack-texts";
import { setUpThroughApi } from "./account-steps";
import { followAttacks, readTracesOfAttacks } from "./attack-steps";
import { expectNoAxeViolationsInPanel, rightPanel } from "./discussion-steps";
import {
  openProposal,
  openProposalsPreview,
  proposalButton,
  proposalHead,
  proposalListTab,
  proposalRow,
  proposalRows,
  proposalsPanel,
  proposalsTab,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

/** Each view and a text only it has. */
const views = [
  { name: "proposals", text: "Add wishlists" },
  { name: "proposals-empty", text: "No proposals yet." },
  { name: "proposals-loading", text: "Loading proposals..." },
  { name: "proposals-failed", text: "The server could not be reached." },
  { name: "proposals-outdated", text: "This list may not be up to date." },
  { name: "proposals-ended", text: "The proposals of this diagram can no longer be reached." },
  { name: "proposals-gone", text: "This proposal does not exist anymore." },
];

/** Whether the panel or something in it is wider than its place. */
const hasSidewaysOverflow = (page: Page) =>
  rightPanel(page).evaluate((panel) =>
    [panel, ...panel.querySelectorAll("*")].some(
      (element) =>
        !element.classList.contains("sr-only") &&
        getComputedStyle(element).display !== "inline" &&
        element.scrollWidth > element.clientWidth + 1,
    ),
  );

for (const { name, text } of views) {
  test(`PR-02.1 the preview's ${name} fits its panel, and axe finds nothing in both themes`, async ({
    page,
  }) => {
    await openProposalsPreview(page, name);
    await expect(proposalsTab(page)).toHaveAttribute("aria-selected", "true");
    await expect(proposalsPanel(page)).toContainText(text);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await expectNoAxeViolationsInPanel(page, `${name}, ${colorScheme}`);
    }
    for (const width of [1600, 1024, 390]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await hasSidewaysOverflow(page), `at ${width} px`).toBe(false);
    }
  });
}

test("PR-02.1 a row has the title, who sent it and through what, when, its state and the days left", async ({
  page,
}) => {
  await openProposalsPreview(page);
  await expect(proposalListTab(page, "Open")).toHaveAttribute("aria-selected", "true");
  await expect(proposalsTab(page)).toHaveAccessibleName(/^Proposals\s*3\s*open$/);
  await expect(proposalRows(page)).toHaveCount(3);
  const [newest, own, oldest] = [0, 1, 2].map((position) => proposalRows(page).nth(position));
  await expect(newest!).toContainText("Add wishlists");
  await expect(newest!).toContainText("Raihan, through the API · 5 minutes ago");
  await expect(newest!).toContainText("Open · 30 days left");
  await expect(own!).toContainText("Shibbir, through MCP · 2 days ago");
  await expect(own!).toContainText("Open · 28 days left");
  await expect(oldest!).toContainText("Deleted account, through MCP");
  await expect(oldest!).toContainText("Open · Less than a day left");

  await proposalListTab(page, "Open").press("ArrowRight");
  await expect(proposalListTab(page, "Closed")).toBeFocused();
  await expect(proposalRows(page).locator("[data-proposal-title]")).toHaveText([
    "Keep the price at the time of the order",
    "Remove the reviews",
    "Rename suppliers to vendors",
    "Add warehouses",
  ]);
  await expect(proposalRows(page).locator("[data-proposal-state]")).toHaveText([
    "Applied",
    "Declined",
    "Declined",
    "Expired",
  ]);
  await expect(proposalsPanel(page)).not.toContainText("left");
});

test("PR-02.1 the head says who closed a proposal, when and why", async ({ page }) => {
  await openProposalsPreview(page);
  await proposalListTab(page, "Closed").click();
  const closedBy = proposalHead(page).locator("[data-proposal-closed-by]");
  for (const [title, text] of [
    ["Keep the price at the time of the order", "Applied by Shibbir · 3 days ago"],
    ["Remove the reviews", "Declined by Raihan · 5 days ago"],
    ["Rename suppliers to vendors", /^Declined by Deleted account · /],
    ["Add warehouses", /^Nobody decided about it in time · /],
  ] as const) {
    await openProposal(page, title);
    await expect(proposalButton(page, "Back")).toBeFocused();
    await expect(closedBy).toHaveText(text);
    await expect(proposalHead(page).locator("[data-proposal-decline-reason]")).toHaveCount(
      title === "Remove the reviews" ? 1 : 0,
    );
    await proposalButton(page, "Back").press("Enter");
    await expect(proposalRow(page, title).getByRole("button")).toBeFocused();
  }
});

test("AC-07.6 in the preview who closed a proposal has a photo or initials, and who sent it none", async ({
  page,
}) => {
  await openProposalsPreview(page);
  await proposalListTab(page, "Closed").click();
  await expect(proposalRows(page).locator("img")).toHaveCount(0);
  const closer = proposalHead(page).locator("[data-proposal-closer]");
  await openProposal(page, "Keep the price at the time of the order");
  await expect(closer.locator("img")).toHaveCount(1);
  await proposalButton(page, "Back").click();
  await openProposal(page, "Remove the reviews");
  await expect(closer.locator("> span")).toHaveText("R");
  await expect(closer.locator("img")).toHaveCount(0);
});

test("VH-07.3 an applied proposal leads to the preview of the version before it", async ({
  page,
}) => {
  await openProposalsPreview(page);
  await proposalListTab(page, "Closed").click();
  await openProposal(page, "Keep the price at the time of the order");
  const link = proposalHead(page).getByRole("link", { name: "Preview the version before it" });
  await expect(link).toHaveAttribute("href", /\/versions\/first-draft$/);
  await expect(link).toHaveAttribute("target", "_blank");
});

test("PR-02.1 the list comes 50 at a time, and the focus goes to the first that came", async ({
  page,
}) => {
  await openProposalsPreview(page, "proposals-many");
  await expect(proposalRows(page)).toHaveCount(50);
  await proposalButton(page, "Show more").press("Enter");
  await expect(proposalRows(page)).toHaveCount(70);
  await expect(proposalButton(page, "Show more")).toHaveCount(0);
  await expect(proposalRows(page).nth(50).getByRole("button")).toBeFocused();
});

test("PR-02.1 a proposal that expires while the panel is open changes by itself", async ({
  page,
}) => {
  await page.clock.install();
  await openProposalsPreview(page);
  const title = "Index the columns that the monthly reports read";
  await openProposal(page, title);
  await expect(proposalButton(page, "Decline")).toBeVisible();
  await page.clock.fastForward("12:00:01");
  await expect(proposalHead(page).locator("[data-proposal-state]")).toHaveText("Expired");
  await expect(proposalButton(page, "Decline")).toHaveCount(0);
  await expect(proposalButton(page, "Reopen")).toBeVisible();
  await proposalButton(page, "Back").click();
  await expect(proposalRows(page)).toHaveCount(2);
  await proposalListTab(page, "Closed").click();
  await expect(proposalRow(page, title)).toContainText("Expired");
});

test("PR-02.1 Try again reads a list that failed", async ({ page }) => {
  await openProposalsPreview(page, "proposals-failed");
  await proposalButton(page, "Try again").click();
  await expect(proposalRows(page)).toHaveCount(3);
});

test("PR-04.5 Decline takes a reason of at most 500 characters or none, and Reopen clears it", async ({
  page,
}) => {
  await openProposalsPreview(page);
  await openProposal(page, "Add wishlists");
  const dialog = page.getByRole("dialog", { name: "Decline this proposal?" });
  const reasonField = dialog.getByRole("textbox", { name: "Reason (optional)" });
  const declineButton = dialog.getByRole("button", { name: "Decline" });

  await proposalButton(page, "Decline").click();
  await reasonField.fill("Not now");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(proposalButton(page, "Decline")).toBeFocused();

  await proposalButton(page, "Decline").click();
  await expect(reasonField).toHaveValue("");
  // One character each, and two units of the browser's text.
  await reasonField.fill("\u{1f600}".repeat(501));
  await expect(dialog).toContainText("501 of 500 characters");
  await expect(declineButton).toBeDisabled();
  await reasonField.fill("\u{1f600}".repeat(500));
  await expect(declineButton).toBeEnabled();
  await reasonField.fill("Not now.\nAsk again in May.");
  await declineButton.click();
  await expect(dialog).toHaveCount(0);
  await expect(proposalButton(page, "Back")).toBeFocused();
  await expect(proposalHead(page)).toContainText("Declined by Shibbir · now");
  const reason = proposalHead(page).locator("[data-proposal-decline-reason]");
  expect(await reason.evaluate((element) => (element as HTMLElement).innerText)).toBe(
    "Not now.\nAsk again in May.",
  );

  await proposalButton(page, "Reopen").press("Enter");
  await expect(proposalHead(page)).toContainText("Open · 30 days left");
  await expect(reason).toHaveCount(0);
  await expect(proposalButton(page, "Back")).toBeFocused();

  await proposalButton(page, "Decline").click();
  await declineButton.click();
  await expect(proposalHead(page)).toContainText("Declined by Shibbir");
  await expect(reason).toHaveCount(0);
});

test("PR-06.3 Delete asks first, and the list has the focus after it", async ({ page }) => {
  await openProposalsPreview(page);
  await openProposal(page, "Add wishlists");
  const dialog = page.getByRole("dialog", { name: "Delete this proposal?" });
  await proposalButton(page, "Delete").click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(proposalButton(page, "Delete")).toBeFocused();
  await proposalButton(page, "Delete").click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(proposalRows(page)).toHaveCount(2);
  await expect(proposalListTab(page, "Open")).toBeFocused();
  await expect(proposalsTab(page)).toHaveAccessibleName(/^Proposals\s*2\s*open$/);
});

test("PR-02.1 a decision that fails says why where it was made", async ({ page }) => {
  await openProposalsPreview(page, "proposals-refused");
  await openProposal(page, "Add wishlists");
  await proposalButton(page, "Decline").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill("Not now");
  await dialog.getByRole("button", { name: "Decline" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("The server could not be reached.");
  await expect(dialog.getByRole("textbox")).toHaveValue("Not now");
  await page.keyboard.press("Escape");
  await expect(proposalHead(page)).toContainText("Open · 30 days left");

  await proposalButton(page, "Back").click();
  await proposalListTab(page, "Closed").click();
  await openProposal(page, "Remove the reviews");
  await proposalButton(page, "Reopen").click();
  await expect(proposalHead(page).getByRole("alert")).toHaveText(
    "The server could not be reached.",
  );
});

test("PR-07.4 view and comment decide nothing, and comment deletes what its own token sent", async ({
  page,
}) => {
  for (const [viewName, namesOfOwn] of [
    ["proposals-view-only", ["Review changes"]],
    ["proposals-can-comment", ["Review changes", "Delete"]],
  ] as const) {
    await openProposalsPreview(page, viewName);
    await openProposal(page, "Split the name of a user");
    await expect(proposalHead(page).getByRole("button")).toHaveText([...namesOfOwn]);
    await expect(proposalHead(page)).toContainText("People who can edit this diagram decide");
    await proposalButton(page, "Back").click();
    await openProposal(page, "Add wishlists");
    await expect(proposalHead(page).getByRole("button")).toHaveText(["Review changes"]);
    await proposalButton(page, "Back").click();
    await proposalListTab(page, "Closed").click();
    await openProposal(page, "Remove the reviews");
    await expect(proposalHead(page).getByRole("button")).toHaveText(["Review changes"]);
  }
});

test("PR-02.4 no attack text and no Markdown in a title, message, name or reason does anything", async ({
  page,
  server,
}) => {
  test.setTimeout(120_000);
  const { dialogs, foreignRequests } = followAttacks(page, server.origin);
  await openProposalsPreview(page, "proposals-attacks");
  const allTexts = [
    "# Title\n\n**bold** and [a link](https://other.example/) and `code`\n\n- one",
    ...attackTexts,
  ];
  const textsOf = (selector: string) =>
    proposalsPanel(page)
      .locator(selector)
      .evaluateAll((elements) => elements.map((element) => element.textContent));

  for (const [listName, idBeginning] of [
    ["Open", "open-attack"],
    ["Closed", "declined-attack"],
  ] as const) {
    await proposalListTab(page, listName).click();
    await expect(proposalRows(page)).toHaveCount(allTexts.length);
    expect(await textsOf("[data-proposal-title]")).toEqual(allTexts);
    expect(await textsOf("[data-proposal-sender] bdi")).toEqual(allTexts);
    expect(await readTracesOfAttacks(page)).toEqual([]);
    for (const [position, text] of allTexts.entries()) {
      const id = `${idBeginning}-${position}`;
      await page.locator(`#proposal-row-${id}`).click();
      await expect(page.locator(`[data-proposal-head="${id}"]`)).toBeVisible();
      expect(await textsOf("[data-proposal-title]")).toEqual([text]);
      expect(await textsOf("[data-proposal-message]")).toEqual([text]);
      expect(await textsOf("[data-proposal-sender] bdi")).toEqual([text]);
      if (listName === "Closed") {
        expect(await textsOf("[data-proposal-decline-reason]")).toEqual([text]);
        expect(await textsOf("[data-proposal-closed-by] bdi")).toEqual([text]);
      }
      expect(await readTracesOfAttacks(page)).toEqual([]);
      await expect(proposalsPanel(page).getByRole("link")).toHaveCount(0);
      await proposalButton(page, "Back").click();
    }
  }
  await page.waitForLoadState("networkidle");
  expect(dialogs).toEqual([]);
  expect(foreignRequests).toEqual([]);
});

test("PR-02.4 the line breaks of a message show, and nothing else is made of it", async ({
  page,
}) => {
  await openProposalsPreview(page);
  await openProposal(page, "Add wishlists");
  const message = proposalHead(page).locator("[data-proposal-message]");
  const lines = (await message.evaluate((element) => (element as HTMLElement).innerText)).split(
    "\n",
  );
  expect(lines).toContain("- wishlists belongs to one person");
  expect(lines).toContain("- wishlist_items has the products in it");
  await expect(message.locator("*")).toHaveCount(0);
});
