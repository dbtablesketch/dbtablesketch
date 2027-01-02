// While the assistant is off nothing shows that it exists (AI-01.4), against the real binary, and an
// editor that was open before learns it from the answer to its next question. People's own AI keys are off
// too: with them on there is a way to an assistant (AI-13.6, `own-ai-key-off.spec.ts`).
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { openBlogFromTheList, withoutFileSystemAccess } from "../e2e/diagram-files";
import {
  askAssistant,
  assistantField,
  assistantPanel,
  assistantTab,
  expectNoAssistant,
  followPanelCode,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { onlineShopId, openOnlineShop, openOnlineShopFromServer } from "./diagram-steps";
import { startFakeAssistantProvider } from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({
  viewport: { width: 1600, height: 1000 },
  serverSettings: { DBTABLESKETCH_ASSISTANT_OWN_KEYS_ALLOWED: "false" },
});

test("AI-01.4 off, no tab, menu entry or command is there, no code is asked for and the route is not found", async ({
  page,
}) => {
  const hasPanelCode = followPanelCode(page);
  await openOnlineShopFromServer(page);
  await expectNoAssistant(page);
  expect(await hasPanelCode()).toBe(false);

  const answer = await page.request.post(`/api/diagrams/${onlineShopId}/assistant/answers`, {
    data: {
      provider_host: "api.example.com",
      revision: 1,
      messages: [{ author: "person", text: "How many tables are there?" }],
      selected_table_ids: [],
    },
  });
  expect(answer.status()).toBe(404);
  expect(await answer.json()).toMatchObject({ error: { code: "not_found" } });
});

test("AI-01.4 turned off, an open editor is told with its next question, and has none after a reload", async ({
  page,
}) => {
  const provider = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "Eight tables.",
  }));
  try {
    await openOnlineShopFromServer(page);
    await setAssistant(page.request, provider);
    await page.reload();
    await openAgreedAssistant(page);

    await setAssistant(page.request, { enabled: false });
    await askAssistant(page, "How many tables are there?");
    await expect(assistantPanel(page).getByRole("alert")).toContainText(
      "The assistant is turned off",
    );
    await expect(assistantField(page)).toHaveValue("How many tables are there?");
    expect(provider.requests).toHaveLength(0);

    await openOnlineShop(page);
    await expectNoAssistant(page);
  } finally {
    await provider.close();
  }
});

test("AI-01.4 a diagram of the playground has no assistant while the server has one", async ({
  page,
}) => {
  const provider = await startFakeAssistantProvider("openai_compatible", () => ({
    text: "Eight tables.",
  }));
  try {
    await openOnlineShopFromServer(page);
    await setAssistant(page.request, provider);
    await page.reload();
    await expect(assistantTab(page)).toBeVisible();

    const hasPanelCode = followPanelCode(page);
    await withoutFileSystemAccess(page);
    await openBlogFromTheList(page, playgroundDiagrams);
    await expectNoAssistant(page);
    expect(await hasPanelCode()).toBe(false);
  } finally {
    await provider.close();
  }
});
