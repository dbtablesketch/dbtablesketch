// Mentions in the design preview (DS-09.1): messages with them and the list of people at the field, on a
// pretend server in the page.
import { setUpThroughApi } from "./account-steps";
import { openDesignPreview } from "./design-preview-steps";
import {
  answerField,
  discussionsPanel,
  discussionsTab,
  expectNoAxeViolationsInPanel,
  messageShown,
  openDiscussion,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

// Until the server is set up every page leads to its setup.
test.beforeEach(({ request }) => setUpThroughApi(request));

for (const colorScheme of ["light", "dark"] as const) {
  test(`DS-09.1 the preview shows mentions and the people to choose from in ${colorScheme}`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openDesignPreview(page, "?show=discussions");
    await discussionsTab(page).click();
    await openDiscussion(page, "The order total");
    const mentions = messageShown(page, "finance answers by Friday").locator("[data-mention]");
    await expect(mentions).toHaveText(["@Ada Admin", "@Ana Example"]);
    await expect(mentions.first()).toHaveAttribute("data-mention", "reader");

    await answerField(page).focus();
    await page.keyboard.type("Thank you @");
    const offered = discussionsPanel(page).getByRole("listbox", { name: "People to mention" });
    await expect(offered.getByRole("option")).toHaveText([
      "Ana Example",
      "Bea Member",
      "Cleo Example",
    ]);
    // Over the field, inside the window and as wide as the field.
    const [listBox, fieldBox] = [
      await offered.boundingBox(),
      await answerField(page).boundingBox(),
    ];
    expect(listBox!.y + listBox!.height).toBeLessThanOrEqual(fieldBox!.y);
    expect(listBox!.width).toBeCloseTo(fieldBox!.width, 0);
    await expectNoAxeViolationsInPanel(page, "with the people to mention");
    await page.keyboard.press("Tab");
    await expect(answerField(page)).toHaveValue("Thank you @Ana Example ");
    await expect(answerField(page)).toBeFocused();
  });
}
