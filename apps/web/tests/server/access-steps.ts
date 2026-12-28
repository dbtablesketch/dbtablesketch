// Shared steps of the tests of people's access to a diagram (TM-03): the online shop in a team, whose
// member has the one level a test is about.
import type { APIRequestContext, Page } from "@playwright/test";

import { member, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { onlineShopId, onlineShopText } from "./diagram-steps";
import { expect } from "./server-fixture";
import { cleo, createTeam, joinTeam, readPeople, signUpInPage } from "./team-steps";

export type Level = "view" | "comment" | "edit" | "admin";

/** Gives the person a direct grant on the online shop, as somebody who manages its access. */
export async function grantLevel(
  manager: APIRequestContext,
  userId: string,
  level: Level,
): Promise<void> {
  const granted = await manager.put(`/api/diagrams/${onlineShopId}/access/users/${userId}`, {
    data: { level },
  });
  expect(granted.status()).toBe(200);
}

/** Takes the person's direct grant away, which leaves them no level on the online shop. */
export async function removeLevel(manager: APIRequestContext, userId: string): Promise<void> {
  const removed = await manager.delete(`/api/diagrams/${onlineShopId}/access/users/${userId}`);
  expect(removed.status()).toBe(204);
}

/** The id of the one team the person is in. */
export async function readTeamId(request: APIRequestContext): Promise<string> {
  const answer = await request.get("/api/teams");
  expect(answer.status()).toBe(200);
  const [team] = (await answer.json()) as { id: string }[];
  return team?.id ?? "";
}

/**
 * Sets the server up with the online shop in a team: `request` is the team's owner, and the page is
 * signed in as a member whose only source of a level is a direct grant. Returns the member's id.
 */
export async function shareShopWithMember(
  page: Page,
  request: APIRequestContext,
  level: Level,
): Promise<string> {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, "Shop team");
  await signUpInPage(page, member);
  await joinTeam(request, page.request, teamId, { email: member.email, role: "member" });
  const created = await request.post(`/api/diagrams?team_id=${teamId}`, {
    data: onlineShopText,
    headers: { "Content-Type": "application/json" },
  });
  expect(created.status()).toBe(201);
  // Everyone gives edit on a new diagram, which would win over a lower grant.
  const groups = await request.get(`/api/teams/${teamId}/groups`);
  expect(groups.status()).toBe(200);
  for (const { id } of (await groups.json()) as { id: string }[]) {
    const removed = await request.delete(`/api/diagrams/${onlineShopId}/access/groups/${id}`);
    expect(removed.status()).toBe(204);
  }
  const people = await readPeople(request, teamId);
  const memberId = people.find((person) => person.email === member.email)?.user_id ?? "";
  await grantLevel(request, memberId, level);
  return memberId;
}

/** Makes Cleo a guest of the diagram through the API, in a browser of their own. */
export async function makeGuest(
  owner: APIRequestContext,
  guestPage: Page,
  diagramId: string,
  level: "view" | "comment",
): Promise<void> {
  const invited = await owner.post(`/api/diagrams/${diagramId}/invitations`, {
    data: { email: cleo.email, level },
  });
  expect(invited.status()).toBe(201);
  const { link } = (await invited.json()) as { link: string };
  const accepted = await guestPage.request.post("/api/invitations/accept", {
    data: { token: new URL(link).hash.slice(1) },
  });
  expect(accepted.status()).toBe(200);
}
