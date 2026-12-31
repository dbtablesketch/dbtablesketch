// The whole way of a proposal (PR-01 to PR-07, AP-07, MC-04.3) against the real binary: a program with a
// token reads the diagram and proposes, two people see it, one applies it, undoes it, opens it again and
// declines it, and the program reads why. The page is a member of the shop's team, and `request` is the
// team's owner, for whom the program acts.
import { card } from "../e2e/canvas-behavior-pages";
import { changeReview, expectReview, reviewRow } from "../e2e/change-review-pages";
import { shareShopWithMember } from "./access-steps";
import { admin, member } from "./account-steps";
import { answerForProgram } from "./api-token-steps";
import { applyReview } from "./applied-proposal-steps";
import { onlineShopId, openOnlineShop, storedDocument, type StoredDocument } from "./diagram-steps";
import { openShopForAdmin } from "./live-steps";
import { callAgentTool } from "./mcp-steps";
import {
  expectOpenCount,
  makeProposingToken,
  openProposal,
  openProposalsTab,
  proposalButton,
  proposalHead,
  proposalListTab,
  proposalRow,
  sendProposal,
} from "./proposal-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 1600, height: 1000 } });

const title = "Call the mail address by its whole name";
const message = "The import of last month mixed it up with the postal address.";
const reason = "Not before the summer.\nThe shop's app reads the old name.";

test("PR-02.2 PR-04.4 AP-07.4 a program proposes, two people see it, one applies, undoes, reopens and declines it", async ({
  page,
  request,
  browser,
  server,
}) => {
  test.setTimeout(120_000);
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  const adminPage = await openShopForAdmin(browser, server.origin);
  const expectForBoth = async (count: number) => {
    await expectOpenCount(page, count);
    await expectOpenCount(adminPage, count);
  };
  await expectForBoth(0);

  // The program knows the column only from what it reads.
  const read = await answerForProgram(
    server.origin,
    token,
    `/v1/diagrams/${onlineShopId}/schema-full`,
  );
  expect(read.status).toBe(200);
  const { document } = (read.body as { data: { document: StoredDocument } }).data;
  const mailColumn = document.schema.tables
    .find(({ name }) => name === "users")
    ?.columns.find(({ name }) => name === "email");
  const proposalId = await sendProposal(
    server.origin,
    token,
    title,
    [{ op: "column.update", id: mailColumn?.id ?? "", set: { name: "email_address" } }],
    onlineShopId,
    message,
  );
  const askAboutIt = async () => {
    const answer = await answerForProgram(server.origin, token, `/v1/proposals/${proposalId}`);
    expect(answer.status).toBe(200);
    return (answer.body as { data: Record<string, unknown> }).data;
  };
  await expectForBoth(1);

  // The address in the program's answer leads to the review.
  const { url } = await askAboutIt();
  await page.goto(new URL(String(url), server.origin).href);
  await expectReview(page, title);
  await expect(changeReview(page)).toContainText(message);
  await expect(reviewRow(page, "email renamed to email_address")).toBeVisible();
  const mailName = async () =>
    (await storedDocument(page)).document.schema.tables
      .flatMap(({ columns }) => columns)
      .find(({ id }) => id === mailColumn?.id)?.name;
  expect(await mailName()).toBe("email");

  await applyReview(page);
  await expect.poll(mailName).toBe("email_address");
  await expectForBoth(0);
  await expect(
    adminPage
      .locator("[data-sonner-toast]")
      .filter({ hasText: `${member.name} applied the proposal ${title}.` }),
  ).toBeVisible();
  expect(await askAboutIt()).toMatchObject({ state: "applied", applied_revision: 2 });

  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(mailName).toBe("email");
  await page
    .locator("[data-sonner-toast]")
    .getByRole("button", { name: "Reopen proposal" })
    .click();
  await expectForBoth(1);
  expect(await askAboutIt()).toMatchObject({ state: "open", closed_at: null });

  // The other person says no.
  await openProposalsTab(adminPage);
  await openProposal(adminPage, title);
  await proposalButton(adminPage, "Decline").click();
  const question = adminPage.getByRole("dialog", { name: "Decline this proposal?" });
  await question.getByLabel("Reason").fill(reason);
  await question.getByRole("button", { name: "Decline", exact: true }).click();
  await expectForBoth(0);
  await expect(proposalHead(page)).toContainText("The shop's app reads the old name.");
  await expect(proposalHead(page)).toContainText(`Declined by ${admin.name}`);
  expect(await askAboutIt()).toMatchObject({ state: "declined", decline_reason: reason });
  expect(await mailName()).toBe("email");
  await adminPage.context().close();
});

test("MC-04.3 what an agent proposes shows as sent through MCP, and nothing changes until a person applies it", async ({
  page,
  request,
  server,
}) => {
  await shareShopWithMember(page, request, "edit");
  const token = await makeProposingToken(request);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openOnlineShop(page);
  await expectOpenCount(page, 0);

  const sent = await callAgentTool(server.origin, token, "propose_diagram_changes", {
    diagram_id: onlineShopId,
    title,
    message,
    patch: {
      version: 1,
      ops: [{ op: "column.update", id: "users.email", set: { name: "email_address" } }],
    },
  });
  expect(sent.status).toBe(200);
  expect(sent.text).toContain("Nothing changes in the diagram until a person applies it");
  expect(sent.text).toMatch(/0 added, \d changed, 0 removed, 0 in the layout/);
  await expectOpenCount(page, 1);
  expect((await storedDocument(page)).revision).toBe(1);
  await openProposalsTab(page);
  await expect(proposalRow(page, title)).toContainText(`${admin.name}, through MCP`);
  await openProposal(page, title);
  await expect(proposalHead(page)).toContainText(`${admin.name}, through MCP`);

  // The address that the agent hands on is the review's.
  const address = /^- address: (\S+)$/m.exec(sent.text)?.[1];
  expect(address).toMatch(/\?proposal=/);
  await page.goto(new URL(address!, server.origin).href);
  await expectReview(page, title);
  await applyReview(page);
  await expect(card(page, "users")).toContainText("email_address");
  const proposalId = new URL(address!, server.origin).searchParams.get("proposal");
  const status = await callAgentTool(server.origin, token, "get_proposal_status", {
    proposal_id: proposalId,
  });
  expect(status.text).toContain("A person applied it");
  await expectOpenCount(page, 0);
  await proposalButton(page, "Back").click();
  await proposalListTab(page, "Closed").click();
  await expect(proposalRow(page, title)).toContainText("Applied");
});
