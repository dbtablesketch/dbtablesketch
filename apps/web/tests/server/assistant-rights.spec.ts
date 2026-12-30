// Who the assistant is there for (AI-01.5), against the real binary: whoever may edit the open diagram,
// and only while they may. The page is a member of the shop's team; `request` is the admin, who changes
// the level.
import { linkHash, linkSql } from "../e2e/diagram-links-pages";
import { expectTablesInStatusBar } from "../e2e/import-dialog-pages";
import { grantLevel, shareShopWithMember } from "./access-steps";
import { setUpThroughApi } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  chatMessages,
  expectNoAssistant,
  followPanelCode,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { openOnlineShop } from "./diagram-steps";
import { rightPanel } from "./discussion-steps";
import { startFakeAssistantProvider, type FakeAssistantProvider } from "./fake-assistant-provider";
import { followLiveConnection } from "./live-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

let provider: FakeAssistantProvider;
let release = () => {};
test.beforeEach(async () => {
  const whenReleased = new Promise<void>((resolve) => (release = resolve));
  provider = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "The shop has ",
    heldBack: { text: "eight tables.", whenReleased },
  }));
});
test.afterEach(async () => {
  release();
  await provider.close();
});

for (const level of ["view", "comment"] as const) {
  test(`AI-01.5 with ${level} nothing says that there is an assistant, also with its tab open before`, async ({
    page,
    request,
  }) => {
    const memberId = await shareShopWithMember(page, request, "edit");
    await setAssistant(request, provider);
    await openOnlineShop(page);
    await assistantTab(page).click();
    await expect(assistantPanel(page)).toBeVisible();

    await grantLevel(request, memberId, level);
    // From here on, also what comes from the browser's cache.
    const hasPanelCode = followPanelCode(page);
    await page.reload();
    await expect(page.getByTestId("editor-title")).toHaveText("Online shop");
    await expect(rightPanel(page).getByRole("tab", { name: "Issues" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expectNoAssistant(page);
    expect(await hasPanelCode()).toBe(false);
    expect(provider.requests).toHaveLength(0);
  });
}

test("AI-01.5 a level that ends while an answer runs ends the answer, and nothing of it is offered", async ({
  page,
  request,
}) => {
  const memberId = await shareShopWithMember(page, request, "edit");
  await setAssistant(request, provider);
  const connection = await followLiveConnection(page);
  await openOnlineShop(page);
  await expect.poll(() => connection.hasJoined()).toBe(true);
  await openAgreedAssistant(page);
  await askAssistant(page, "How many tables are there?");
  await expect(lastAnswer(page)).toContainText("The shop has");

  await grantLevel(request, memberId, "view");
  await expect(assistantTab(page)).toHaveCount(0);
  await expect(assistantPanel(page)).toHaveCount(0);
  await expect.poll(() => provider.brokenOffCount()).toBe(1);

  // With edit again the chat is there, and the answer is not complete.
  await grantLevel(request, memberId, "edit");
  await assistantTab(page).click();
  await expect(lastAnswer(page)).toContainText("This answer is not complete.");
  await expect(assistantButton(page, "View changes")).toHaveCount(0);
  await expect(assistantButton(page, "Send")).toBeVisible();
});

test("AI-01.5 a diagram that is not saved says to save it, and can be asked about once it is", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await setAssistant(page.request, provider);
  await page.goto(`/${linkHash("ddl", linkSql)}`);
  await expectTablesInStatusBar(page, 2);
  await assistantTab(page).click();
  await expect(assistantPanel(page).locator("[data-assistant-closed]")).toHaveText(
    "Save the diagram to use the assistant.",
  );
  await expect(assistantField(page)).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
  await assistantButton(page, "Continue").click();
  release();
  await askAssistant(page, "How many tables are there?");
  await expect(lastAnswer(page)).toContainText("eight tables.");
  await expect(chatMessages(page)).toHaveCount(2);
});
