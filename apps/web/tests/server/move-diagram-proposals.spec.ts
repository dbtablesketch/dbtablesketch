// Moving a diagram that has proposals (PR-01.5), against the real binary: the dialog names them beside the
// discussions, and they are there afterwards. What a move does otherwise is in move-diagram.spec.ts. No
// assertion prints the token.
import type { APIRequestContext } from "@playwright/test";

import { readTeamId, shareShopWithMember } from "./access-steps";
import { admin } from "./account-steps";
import { makeTeamTokenThroughApi } from "./api-token-steps";
import { cardOf, openCardMenu } from "./dashboard-pages";
import { onlineShopId, pageInAnotherBrowser } from "./diagram-steps";
import { startDiscussionThroughApi } from "./discussion-steps";
import { expect, test } from "./server-fixture";

/** A program with this token proposes a column for the online shop. */
async function sendProposal(origin: string, tokenText: string, title: string): Promise<void> {
  const answer = await fetch(`${origin}/v1/diagrams/${onlineShopId}/proposals`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenText}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      title,
      patch: {
        version: 1,
        ops: [{ op: "column.add", table_id: "users", column: { id: "born_on", name: "born_on" } }],
      },
    }),
  });
  expect(answer.status).toBe(201);
}

async function openProposalCount(request: APIRequestContext): Promise<number> {
  const answer = await request.get(`/api/diagrams/${onlineShopId}/proposals`);
  expect(answer.status()).toBe(200);
  return ((await answer.json()) as { open_count: number }).open_count;
}

test("PR-01.5 Move to says how many proposals go along, and nothing of them without any", async ({
  page,
  request,
  browser,
  server,
}) => {
  // The page is the member's; the team's owner moves the shop.
  await shareShopWithMember(page, request, "view");
  const teamId = await readTeamId(request);
  const ownerPage = await pageInAnotherBrowser(browser, server.origin);
  await ownerPage.goto(`/?team=${teamId}`);
  const dialog = ownerPage.getByRole("dialog", { name: 'Move "Online shop"' });
  const outlook = dialog.locator("[data-move-outlook]");
  const openDialog = async () => {
    await openCardMenu(ownerPage, onlineShopId);
    await ownerPage.getByRole("menuitem", { name: "Move to", exact: true }).click();
    await expect(outlook).toContainText("1 person loses access.");
  };

  await openDialog();
  await expect(outlook).not.toContainText("proposal");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);

  const tokenText = await makeTeamTokenThroughApi(
    request,
    teamId,
    "Schema script",
    admin.password,
    "read_write",
  );
  await sendProposal(server.origin, tokenText, "Add the day of birth");
  await openDialog();
  await expect(outlook).toContainText("Its proposal goes with it.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);

  await sendProposal(server.origin, tokenText, "Add it once more");
  await startDiscussionThroughApi(request, "Why two totals?");
  await openDialog();
  await expect(outlook).toContainText("Its discussion goes with it");
  await expect(outlook).toContainText("Its 2 proposals go with it.");
  await dialog.getByRole("button", { name: "Move", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(cardOf(ownerPage, onlineShopId)).toHaveCount(0);
  expect(await openProposalCount(request)).toBe(2);
});
