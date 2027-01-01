// The assistant stays inside the editor (AI-01.4), against the real binary with the assistant turned on:
// the shared view, its docs and versions and both embeds have none of it, for a visitor and for the
// owner. The playground is in `assistant-off.spec.ts` and the static build in `assistant-static.spec.ts`.
import type { Page } from "@playwright/test";

import { docsHeading } from "../e2e/docs-public-pages";
import { expectEmbed } from "../e2e/embed-pages";
import { expectFrameMessage, openConnectWindow, signInTitle } from "../e2e/private-embed-pages";
import { expectSharedView } from "../e2e/shared-view-pages";
import { expectVersionPage } from "../e2e/version-pages";
import {
  assistantPanel,
  assistantTab,
  followPanelCode,
  openAgreedAssistant,
  setAssistant,
} from "./assistant-steps";
import { onlineShopId, openOnlineShop, storeOnlineShop } from "./diagram-steps";
import { startFakeAssistantProvider } from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";
import { openVisitorPage, shareOnlineShop } from "./sharing-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

async function expectNoAssistantHere(page: Page): Promise<void> {
  await expect(assistantTab(page)).toHaveCount(0);
  await expect(assistantPanel(page)).toHaveCount(0);
  await expect(page.getByText(/assistant/i)).toHaveCount(0);
  await expect(page.getByText(/own AI key/i)).toHaveCount(0);
  await expect(page.locator('[aria-label*="ssistant"], [title*="ssistant"]')).toHaveCount(0);
}

for (const visitorKind of ["a visitor", "the signed-in owner"]) {
  test(`AI-01.4 the shared view, its docs and versions and both embeds have no assistant for ${visitorKind}`, async ({
    page,
    browser,
    server,
  }) => {
    const provider = await startFakeAssistantProvider("openai_compatible", () => ({
      text: "Eight tables.",
    }));
    try {
      await storeOnlineShop(page);
      await setAssistant(page.request, provider);
      const tagged = await page.request.post(`/api/diagrams/${onlineShopId}/versions`, {
        data: { name: "First draft", note: "", revision: 1 },
      });
      expect(tagged.status()).toBe(201);
      const { version_id: versionId } = (await tagged.json()) as { version_id: string };
      const shareId = await shareOnlineShop(page.request);

      const isOwner = visitorKind === "the signed-in owner";
      const visitor = isOwner ? page : await openVisitorPage(browser, server.origin);
      const hasPanelCode = followPanelCode(visitor);

      await visitor.goto(`/s/${shareId}`);
      await expectSharedView(visitor, "Online shop");
      await expectNoAssistantHere(visitor);

      await visitor.goto(`/s/${shareId}/docs/orders`);
      await expect(docsHeading(visitor.mainFrame(), "orders")).toBeVisible();
      await expectNoAssistantHere(visitor);

      await visitor.goto(`/s/${shareId}/versions/${versionId}`);
      await expectVersionPage(visitor, "First draft");
      await expectNoAssistantHere(visitor);

      await visitor.goto(`/embed/${shareId}`);
      await expectEmbed(visitor.mainFrame(), "Online shop");
      await expectNoAssistantHere(visitor);

      await visitor.goto(`/embed/d/${onlineShopId}`);
      await expectFrameMessage(visitor.mainFrame(), signInTitle);
      if (isOwner) {
        const connectWindow = await openConnectWindow(visitor, visitor.mainFrame());
        await expect.poll(() => connectWindow.isClosed()).toBe(true);
        await expectEmbed(visitor.mainFrame(), "Online shop");
      }
      await expectNoAssistantHere(visitor);
      expect(await hasPanelCode()).toBe(false);

      if (isOwner) {
        // The editor has it, so what is looked for above is the right thing.
        await openOnlineShop(page);
        await openAgreedAssistant(page);
        expect(await hasPanelCode()).toBe(true);
      }
      expect(provider.requests).toHaveLength(0);
    } finally {
      await provider.close();
    }
  });
}
