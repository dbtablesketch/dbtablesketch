// Others at work in the open discussion of the design preview (`?show=live-discussions`, RT-03.4), on a
// pretend server in the page.
import { setUpThroughApi } from "./account-steps";
import { openDesignPreview } from "./design-preview-steps";
import {
  answerField,
  discussionsPanel,
  expectNoAxeViolationsInPanel,
  messagesShown,
  openDiscussion,
  panelButton,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

test("RT-03.4 the preview shows New messages, and a deleted discussion with what was typed in it", async ({
  page,
}) => {
  // Somebody writes every 4 seconds.
  test.setTimeout(60_000);
  await openDesignPreview(page, "?show=live-discussions");
  await openDiscussion(page, "Notes from moving the catalog");
  const list = discussionsPanel(page).getByRole("group", { name: "Messages", exact: true });
  await list.evaluate((element) => (element.scrollTop = 0));
  await expect(panelButton(page, "New messages")).toBeVisible();
  await expectNoAxeViolationsInPanel(page, "with New messages");
  await panelButton(page, "New messages").click();
  await expect(messagesShown(page).last()).toBeInViewport();

  await answerField(page).fill("One two three");
  // After the three answers.
  await expect(discussionsPanel(page).getByRole("alert")).toHaveText(
    "Ana Example deleted this discussion.",
    { timeout: 25_000 },
  );
  await expect(answerField(page)).toHaveValue("One two three");
  await expect(panelButton(page, "Copy text")).toBeVisible();
  await expectNoAxeViolationsInPanel(page, "with a deleted discussion");
});
