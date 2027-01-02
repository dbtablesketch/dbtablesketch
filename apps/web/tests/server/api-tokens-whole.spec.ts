// The whole way of a token (AP-01, AP-02, AP-03) against the real binary: a member makes it, a program reads
// with it, and an admin of the team revokes it. No assertion prints it.
import { auditEvents } from "../e2e/audit-log-pages";
import { member, signInPage } from "./account-steps";
import { answerForProgram, dialog, makeToken, tokenRow } from "./api-token-steps";
import { onlineShopId, onlineShopText, type StoredDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";
import { teamName } from "./team-invitation-steps";
import { cleo, makeTeamOfThree } from "./team-steps";

test("AP-01.7 AP-02.1 AP-03.1 a member's token reads the team's diagrams until an admin revokes it", async ({
  page,
  request,
  server,
}) => {
  const teamId = await makeTeamOfThree(page, request);
  const created = await request.post(`/api/diagrams?team_id=${teamId}`, {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  const onlineShop = JSON.parse(onlineShopText) as StoredDocument;

  await signInPage(page, member);
  await page.goto("/settings/tokens");
  const tokenText = await makeToken(page, "Nightly report", member.password, teamName);

  const listed = await answerForProgram(server.origin, tokenText);
  expect(listed.status).toBe(200);
  expect(listed.body).toMatchObject({
    data: [
      {
        id: onlineShopId,
        name: onlineShop.name,
        dialect: onlineShop.dialect,
        table_count: onlineShop.schema.tables.length,
        access: "edit",
      },
    ],
    next_cursor: null,
  });
  const diagramPath = `/v1/diagrams/${onlineShopId}`;
  const read = await answerForProgram(server.origin, tokenText, diagramPath);
  expect(read.status).toBe(200);
  expect(read.body).toEqual({ data: (listed.body as { data: unknown[] }).data[0] });

  await signInPage(page, cleo);
  await page.goto(`/settings/teams/${teamId}/tokens`);
  await expect(tokenRow(page, "Nightly report")).toContainText(member.name);
  await page.getByRole("button", { name: `Revoke Nightly report of ${member.name}` }).click();
  await dialog(page).getByRole("button", { name: "Revoke" }).click();
  await expect(page.getByTestId("token-revoked")).toHaveText("Nightly report is revoked.");

  for (const path of ["/v1/diagrams", diagramPath]) {
    const refused = await answerForProgram(server.origin, tokenText, path);
    expect(refused.status).toBe(401);
    expect(refused.body).toMatchObject({ error: { code: "invalid_token" } });
  }

  await page.goto(`/settings/teams/${teamId}/audit`);
  for (const sentence of [
    `${member.name} made the API token Nightly report for the team: read only`,
    `${cleo.name} revoked the API token Nightly report of ${member.name} for the team`,
  ]) {
    await expect(auditEvents(page).filter({ hasText: sentence })).toHaveCount(1);
  }
  expect((await page.content()).includes(tokenText)).toBe(false);

  await signInPage(page, member);
  await page.goto("/settings/tokens");
  await expect(page.getByText("You have no tokens yet.")).toBeVisible();
});
