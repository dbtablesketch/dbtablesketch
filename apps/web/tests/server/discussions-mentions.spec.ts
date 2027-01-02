// Mentions in a message (DS-09.1), against the real binary. The page is a member of the shop's team,
// `request` is the team's owner, and Cleo is another member in a browser of their own.
import type { APIRequestContext, Browser, Page } from "@playwright/test";

import { grantLevel, readTeamId, removeLevel, shareShopWithMember } from "./access-steps";
import { admin, member, signInPage } from "./account-steps";
import { openOnlineShop } from "./diagram-steps";
import {
  answerField,
  answerThroughApi,
  chooseInMessageMenu,
  discussionRow,
  discussionsAddress,
  discussionsPanel,
  discussionsTab,
  goBackToList,
  messageShown,
  messagesShown,
  openDiscussion,
  openDiscussionsTab,
  panelButton,
  startDiscussionThroughApi,
  storedTexts,
} from "./discussion-steps";
import { expect, test } from "./server-fixture";
import { openVisitorPage } from "./sharing-steps";
import { cleo, joinTeam, readPeople, signUpInPage } from "./team-steps";

test.use({ viewport: { width: 1600, height: 1000 } });

const question = "Why two totals?";

const offeredPeople = (page: Page) =>
  discussionsPanel(page).getByRole("listbox", { name: "People to mention" });
const offeredPerson = (page: Page, name: string) =>
  offeredPeople(page).getByRole("option", { name, exact: true });
const mentionsIn = (page: Page, text: string) => messageShown(page, text).locator("[data-mention]");
const changeField = (page: Page) =>
  discussionsPanel(page).getByRole("textbox", { name: "Change the message" });

type People = {
  page: Page;
  request: APIRequestContext;
  browser: Browser;
  server: { origin: string };
};

/** The member and Cleo, who may both comment, and a discussion of the admin's. */
async function shareWithTwo({ page, request, browser, server }: People) {
  const memberId = await shareShopWithMember(page, request, "comment");
  const teamId = await readTeamId(request);
  const cleoPage = await openVisitorPage(browser, server.origin);
  await signUpInPage(cleoPage, cleo);
  await joinTeam(request, cleoPage.request, teamId, { email: cleo.email, role: "member" });
  const people = await readPeople(request, teamId);
  const cleoId = people.find(({ email }) => email === cleo.email)?.user_id ?? "";
  await grantLevel(request, cleoId, "comment");
  const threadId = await startDiscussionThroughApi(request, question);
  return { cleoId, cleoPage, memberId, threadId };
}

async function openQuestion(page: Page): Promise<void> {
  await openOnlineShop(page);
  await openDiscussionsTab(page);
  await openDiscussion(page, question);
}

test("DS-09.1 the arrow keys and Enter mention somebody, whose name the message shows", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { cleoId, cleoPage, threadId } = await shareWithTwo(people);
  await openQuestion(page);
  await answerField(page).focus();
  await page.keyboard.type("Ask @");
  await expect(offeredPeople(page).getByRole("option")).toHaveText([admin.name, cleo.name]);
  await expect(offeredPerson(page, admin.name)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(offeredPerson(page, cleo.name)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(offeredPeople(page)).toHaveCount(0);
  await expect(answerField(page)).toBeFocused();
  await page.keyboard.type("first.");
  await expect(answerField(page)).toHaveValue(`Ask @${cleo.name} first.`);

  // Escape closes the list alone, and what is typed then is text.
  await page.keyboard.type(" Not @Ada");
  await expect(offeredPerson(page, admin.name)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(offeredPeople(page)).toHaveCount(0);
  await expect(answerField(page)).toBeFocused();
  await page.keyboard.press("ControlOrMeta+Enter");

  await expect(mentionsIn(page, "first.")).toHaveText([`@${cleo.name}`]);
  await expect(mentionsIn(page, "first.")).toHaveAttribute("data-mention", "other");
  await expect
    .poll(() => storedTexts(request, threadId))
    .toEqual([question, `Ask @{${cleoId}} first. Not @Ada`]);

  // For Cleo it is their own.
  await openQuestion(cleoPage);
  await expect(mentionsIn(cleoPage, "first.")).toHaveAttribute("data-mention", "reader");
  await cleoPage.context().close();
});

test("DS-09.1 a click mentions somebody, and one who lost access meanwhile is refused with the text kept", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { cleoId, cleoPage, threadId } = await shareWithTwo(people);
  await openQuestion(page);
  await answerField(page).focus();
  await page.keyboard.type("@cle");
  await offeredPerson(page, cleo.name).click();
  await expect(answerField(page)).toBeFocused();
  await expect(answerField(page)).toHaveValue(`@${cleo.name} `);
  await page.keyboard.type("knows");

  await removeLevel(request, cleoId);
  await panelButton(page, "Send").click();
  await expect(discussionsPanel(page).getByRole("alert")).toContainText(
    "Somebody you mention can no longer open this diagram.",
  );
  await expect(answerField(page)).toHaveValue(`@${cleo.name} knows`);
  expect(await storedTexts(request, threadId)).toEqual([question]);
  // Nobody offers them any more.
  await answerField(page).fill("");
  await page.keyboard.type("@");
  await expect(offeredPeople(page).getByRole("option")).toHaveText([admin.name]);

  await grantLevel(request, cleoId, "comment");
  await answerField(page).fill("Nobody then");
  await panelButton(page, "Send").click();
  await expect(messageShown(page, "Nobody then")).toBeVisible();
  await cleoPage.context().close();
});

test("DS-09.1 a mention follows a rename, stays in a changed message, and says when the account is gone", async ({
  page,
  request,
  browser,
  server,
}) => {
  const people = { page, request, browser, server };
  const { cleoId, cleoPage, threadId } = await shareWithTwo(people);
  const text = `Ask @{${cleoId}} about it`;
  await answerThroughApi(page.request, threadId, text);
  await openQuestion(page);
  await expect(mentionsIn(page, "about it")).toHaveText([`@${cleo.name}`]);

  const renamed = await cleoPage.request.patch("/api/account", { data: { name: "Cleo Newname" } });
  expect(renamed.status()).toBe(200);
  await page.reload();
  await openDiscussionsTab(page);
  await openDiscussion(page, question);
  await expect(mentionsIn(page, "about it")).toHaveText(["@Cleo Newname"]);

  // Saved as it was, nothing goes out.
  const changes: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "PUT" && sent.url().includes("/messages/")) {
      changes.push(sent.url());
    }
  });
  await chooseInMessageMenu(page, "about it", "Change");
  await expect(changeField(page)).toHaveValue("Ask @Cleo Newname about it");
  await panelButton(page, "Save").click();
  await expect(changeField(page)).toHaveCount(0);
  expect(changes).toEqual([]);

  await chooseInMessageMenu(page, "about it", "Change");
  const isOnMac = process.platform === "darwin";
  await changeField(page).press(isOnMac ? "Meta+ArrowUp" : "Control+Home");
  await page.keyboard.type("Please: ");
  await changeField(page).press(isOnMac ? "Meta+ArrowDown" : "Control+End");
  await page.keyboard.type(", or @ada");
  await offeredPerson(page, admin.name).click();
  await panelButton(page, "Save").click();
  await expect(mentionsIn(page, "Please: ")).toHaveText(["@Cleo Newname", `@${admin.name}`]);
  const [, changedText] = await storedTexts(request, threadId);
  expect(changedText).toMatch(
    new RegExp(`^Please: Ask @\\{${cleoId}\\} about it, or @\\{[^}]+\\}`),
  );

  const deleted = await cleoPage.request.delete("/api/account", {
    data: { password: cleo.password, confirmation: cleo.email },
  });
  expect(deleted.ok()).toBe(true);
  await page.reload();
  await openDiscussionsTab(page);
  await openDiscussion(page, question);
  await expect(mentionsIn(page, "Please: ")).toHaveText(["@Deleted account", `@${admin.name}`]);
  await cleoPage.context().close();
});

test("DS-09.1 a mention that comes with a change is unread until its message is seen", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(90_000);
  const memberId = await shareShopWithMember(page, request, "comment");
  const threadId = await startDiscussionThroughApi(request, question);
  for (let number = 1; number <= 40; number += 1) {
    await answerThroughApi(request, threadId, `Reason ${number}.`);
  }
  // The person's other browser shows the list with the dot.
  const listPage = await openVisitorPage(browser, server.origin);
  await signInPage(listPage, member);
  await openOnlineShop(listPage);
  await openDiscussionsTab(listPage);
  const unreadDot = discussionRow(listPage, "Why two totals").locator("[data-unread-dot]");
  const markedOnOpening = page.waitForResponse((response) => response.url().endsWith("/read"));
  await openQuestion(page);
  await expect(messageShown(page, "Reason 40.")).toBeInViewport();
  await markedOnOpening;
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");

  const marks: string[] = [];
  page.on("request", (sent) => {
    if (sent.method() === "PUT" && sent.url().endsWith("/read")) {
      marks.push(sent.url());
    }
  });
  const { messages } = (await (await request.get(`${discussionsAddress}/${threadId}`)).json()) as {
    messages: { id: string }[];
  };
  const change = async (position: number, text: string) => {
    const address = `${discussionsAddress}/${threadId}/messages/${messages[position]!.id}`;
    expect((await request.put(address, { data: { text } })).status()).toBe(200);
  };

  // The first message is out of view, far above.
  await change(0, `Why two totals, @{${memberId}}?`);
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*1\s*unread$/);
  await expect(unreadDot).toBeVisible();
  await change(39, "Another reason.");
  await expect(messageShown(page, "Another reason.")).toBeInViewport();
  await expect(discussionsTab(page)).toHaveAccessibleName(/^Discussions\s*1\s*unread$/);
  await expect(unreadDot).toBeVisible();
  expect(marks).toEqual([]);

  const list = discussionsPanel(page).getByRole("group", { name: "Messages", exact: true });
  await list.evaluate((element) => (element.scrollTop = 0));
  await expect(messagesShown(page).first().locator("[data-mention=reader]")).toBeInViewport();
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");
  await expect(unreadDot).toHaveCount(0);
  expect(marks).toHaveLength(1);

  // The newest one, which is in view and was marked before, is marked again.
  await list.evaluate((element) => (element.scrollTop = element.scrollHeight));
  await expect(messageShown(page, "Reason 40.")).toBeInViewport();
  await change(40, `The last reason, @{${memberId}}.`);
  await expect(messageShown(page, "The last reason")).toBeInViewport();
  await expect.poll(() => marks.length).toBe(2);
  await expect(discussionsTab(page)).toHaveAccessibleName("Discussions");
  await goBackToList(page);
  await expect(discussionRow(page, `Why two totals, @${member.name}?`)).toBeVisible();
  await expect(discussionRow(page, "Why two totals").locator("[data-unread-dot]")).toHaveCount(0);
  await listPage.context().close();
});
