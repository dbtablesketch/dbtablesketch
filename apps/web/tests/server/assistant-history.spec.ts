// The chat with the assistant is kept in the browser, and forgotten (AI-09), against the real binary and
// a provider inside the test.
import type { Page } from "@playwright/test";

import { applyChanges, expectReview } from "../e2e/change-review-pages";
import { readTeamId, shareShopWithMember } from "./access-steps";
import { admin, member, signInPage } from "./account-steps";
import {
  askAssistant,
  assistantButton,
  assistantField,
  assistantPanel,
  assistantTab,
  chatMessages,
  lastAnswer,
  openAgreedAssistant,
  setAssistant,
  suggest,
  suggestionReviewTitle,
  viewChanges,
  wishlistOperations,
} from "./assistant-steps";
import { cardOf } from "./dashboard-pages";
import { onlineShopId, openOnlineShop } from "./diagram-steps";
import {
  startFakeAssistantProvider,
  type FakeAssistantProvider,
  type ModelTurn,
} from "./fake-assistant-provider";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const secret = "a secret about wishlists";

/** What the model does, a turn for each request; the test fills it before it asks. */
let turns: ModelTurn[] = [];
let provider: FakeAssistantProvider;

// The page is a member of the shop's team with edit; `request` is the admin.
test.beforeEach(async ({ page, request }) => {
  turns = [];
  provider = await startFakeAssistantProvider(
    "openai_compatible",
    () => turns.shift() ?? { text: "Eight tables." },
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await shareShopWithMember(page, request, "edit");
  await setAssistant(request, provider);
});
test.afterEach(() => provider.close());

/** Everything this browser stores for the server's address, by where it is. */
function readBrowserStorage(page: Page): Promise<{ databases: string; elsewhere: string }> {
  return page.evaluate(async () => {
    const answerOf = <Answer>(request: IDBRequest<Answer>) =>
      new Promise<Answer>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const kept: unknown[] = [];
    for (const { name } of await indexedDB.databases()) {
      const database = await answerOf(indexedDB.open(name!));
      for (const storeName of database.objectStoreNames) {
        const store = database.transaction(storeName).objectStore(storeName);
        kept.push(await answerOf(store.getAllKeys()), await answerOf(store.getAll()));
      }
      database.close();
    }
    const elsewhere = [{ ...localStorage }, { ...sessionStorage }, location.href, document.cookie];
    return { databases: JSON.stringify(kept), elsewhere: JSON.stringify(elsewhere) };
  });
}

const storedChats = async (page: Page) => (await readBrowserStorage(page)).databases;

/** Opens the shop and has a chat about the secret, which is stored then. */
async function chatAboutSecret(page: Page): Promise<void> {
  await openOnlineShop(page);
  await openAgreedAssistant(page);
  await askAssistant(page, `Tell me ${secret}.`);
  await expect(lastAnswer(page)).toContainText("Eight tables.");
  await expect.poll(() => storedChats(page)).toContain("Eight tables.");
}

async function expectNothingStored(page: Page): Promise<void> {
  await expect.poll(() => storedChats(page)).not.toContain(secret);
  expect(await storedChats(page)).not.toContain("Eight tables.");
}

test("AI-09.1 AI-07.4 a reload keeps the chat with its suggestion and that it was applied, in the browser's database only", async ({
  page,
}) => {
  await openOnlineShop(page);
  await openAgreedAssistant(page);
  turns = [suggest(wishlistOperations), { text: "Done." }];
  await askAssistant(page, `Tell me ${secret}.`);
  await expect(viewChanges(page)).toBeVisible();
  await expect.poll(() => storedChats(page)).toContain("table.add");

  await page.reload();
  await expect(chatMessages(page)).toHaveCount(2);
  await expect(chatMessages(page).first()).toContainText(secret);
  await viewChanges(page).click();
  await expectReview(page, suggestionReviewTitle);
  await applyChanges(page).click();
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect.poll(() => storedChats(page)).toContain('"state":"applied"');
  await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);

  await page.reload();
  await expect(lastAnswer(page)).toContainText("Applied:");
  await expect(assistantButton(page, "Undo all")).toBeDisabled();
  await expect(lastAnswer(page)).toContainText("The undo history ended");
  expect((await readBrowserStorage(page)).elsewhere).not.toContain("wishlists");
});

test("AI-09.1 another account in the same browser does not see the chat, and its own is still there", async ({
  page,
}) => {
  await chatAboutSecret(page);
  await signInPage(page, admin);
  await openOnlineShop(page);
  await expect(assistantTab(page)).toBeVisible();
  await openAgreedAssistant(page);
  await expect(chatMessages(page)).toHaveCount(0);
  await askAssistant(page, "And me?");
  await expect(lastAnswer(page)).toContainText("Eight tables.");
  expect(provider.requests.at(-1)!.bodyText).not.toContain(secret);

  await signInPage(page, member);
  await openOnlineShop(page);
  await expect(chatMessages(page)).toHaveCount(2);
  await expect(chatMessages(page).first()).toContainText(secret);
});

for (const way of ["/new", "New chat"] as const) {
  test(`AI-09.3 ${way} empties the chat, the storage and the next request`, async ({ page }) => {
    await chatAboutSecret(page);
    const requestCount = provider.requests.length;
    if (way === "/new") {
      await askAssistant(page, "/new");
    } else {
      await assistantButton(page, "New chat").click();
    }
    await expect(chatMessages(page)).toHaveCount(0);
    await expect(assistantField(page)).toBeFocused();
    await expect(assistantField(page)).toHaveValue("");
    await expectNothingStored(page);
    expect(provider.requests).toHaveLength(requestCount);

    await askAssistant(page, "How many tables are there?");
    await expect(lastAnswer(page)).toContainText("Eight tables.");
    const { bodyText } = provider.requests.at(-1)!;
    expect(bodyText).not.toContain(secret);
    expect(bodyText).not.toContain("/new");
    await expect.poll(() => storedChats(page)).toContain("Eight tables.");
    await page.reload();
    await expect(chatMessages(page)).toHaveCount(2);
  });
}

test("AI-09.3 signing out deletes the account's chats in this browser, also in another tab", async ({
  page,
  context,
}) => {
  await chatAboutSecret(page);
  const accountPage = await context.newPage();
  await accountPage.goto("/settings/account");
  await accountPage.getByRole("button", { name: "Sign out", exact: true }).click();
  await accountPage.waitForURL("**/login**");
  await expectNothingStored(accountPage);
  await expect(chatMessages(page)).toHaveCount(0);

  await signInPage(page, member);
  await openOnlineShop(page);
  await expect(assistantField(page)).toBeVisible();
  await expect(chatMessages(page)).toHaveCount(0);
});

test("AI-09.3 a session that only ended deletes nothing", async ({ page }) => {
  await chatAboutSecret(page);
  await page.context().clearCookies();
  await page.goto("/login");
  expect(await storedChats(page)).toContain(secret);
  await signInPage(page, member);
  await openOnlineShop(page);
  await expect(chatMessages(page)).toHaveCount(2);
});

test("AI-09.3 deleting a diagram deletes its chat", async ({ page, request }) => {
  // The team's owner may delete it.
  await signInPage(page, admin);
  await chatAboutSecret(page);
  await page.goto(`/?team=${await readTeamId(request)}`);
  await cardOf(page, onlineShopId).locator("[data-diagram-thumbnail]").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const question = page.getByRole("dialog", { name: 'Delete "Online shop"?' });
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(question).toHaveCount(0);
  await expectNothingStored(page);
});

test("AI-09.3 a diagram that somebody else deleted takes its chat with it when it is opened again", async ({
  page,
  request,
}) => {
  await chatAboutSecret(page);
  await page.goto("/");
  const deleted = await request.delete(`/api/diagrams/${onlineShopId}`);
  expect(deleted.status()).toBe(204);
  await page.goto(`/d/${onlineShopId}`);
  await expectNothingStored(page);
});

for (const problem of ["not allowed", "full"] as const) {
  test(`AI-09.5 with storage that is ${problem} the chat works until the tab is closed, and says so`, async ({
    page,
  }) => {
    await page.addInitScript((isFull) => {
      const databaseName = "dbtablesketch-assistant";
      if (isFull) {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (...values: Parameters<typeof put>) {
          if (this.transaction.db.name === databaseName) {
            throw new DOMException("No room", "QuotaExceededError");
          }
          return put.apply(this, values);
        };
      } else {
        const open = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (...values: Parameters<typeof open>) {
          if (values[0] === databaseName) {
            throw new DOMException("Not allowed", "SecurityError");
          }
          return open.apply(this, values);
        };
      }
    }, problem === "full");
    await openOnlineShop(page);
    await openAgreedAssistant(page);
    await askAssistant(page, "How many tables are there?");
    await expect(lastAnswer(page)).toContainText("Eight tables.");
    const notKept = assistantPanel(page).locator("[data-chat-not-kept]");
    await expect(notKept).toContainText("The chat is gone once you close this tab.");
    await askAssistant(page, "And columns?");
    await expect(chatMessages(page)).toHaveCount(4);
    expect(provider.requests.at(-1)!.bodyText).toContain("How many tables are there?");

    await page.reload();
    await expect(assistantField(page)).toBeVisible();
    await expect(chatMessages(page)).toHaveCount(0);
  });
}
