// Shared steps of the team pages' tests (TM-02.6): a team of three people, one of each role, with the
// names the design preview has.
import type { APIRequestContext, Page } from "@playwright/test";

import { admin, member, openSignUpThroughApi, setUpThroughApi } from "./account-steps";
import { expect } from "./server-fixture";
import { teamName } from "./team-invitation-steps";

export type Person = { name: string; email: string; password: string };

/** The team's admin; the instance's admin owns it. */
export const cleo: Person = {
  name: "Cleo Example",
  email: "cleo@example.com",
  password: "paper clip ".repeat(3),
};

/** Who looks at the team, by their role in it. */
export const peopleByRole = { member, admin: cleo, owner: admin };

export type TeamPerson = { user_id: string; name: string; email: string; role: string };

/** Makes a person's account in the page's own context, which stays signed in as them. */
export async function signUpInPage(page: Page, person: Person): Promise<void> {
  // Whoever was signed in before.
  await page.request.post("/api/auth/sign-out");
  const answer = await page.request.post("/api/auth/sign-up", { data: person });
  expect(answer.status()).toBe(201);
}

export async function createTeam(request: APIRequestContext, name: string): Promise<string> {
  const answer = await request.post("/api/teams", { data: { name } });
  expect(answer.status()).toBe(201);
  return ((await answer.json()) as { id: string }).id;
}

/** Invites the email with one person's cookie and joins with the invited person's. */
export async function joinTeam(
  inviter: APIRequestContext,
  invited: APIRequestContext,
  teamId: string,
  invitation: { email: string; role: string },
): Promise<void> {
  const made = await inviter.post(`/api/teams/${teamId}/invitations`, { data: invitation });
  expect(made.status()).toBe(201);
  const { link } = (await made.json()) as { link: string };
  const accepted = await invited.post("/api/invitations/accept", {
    data: { token: new URL(link).hash.slice(1) },
  });
  expect(accepted.status()).toBe(200);
}

/** The team's people by name, read by one of them. */
export async function readPeople(
  request: APIRequestContext,
  teamId: string,
): Promise<TeamPerson[]> {
  const answer = await request.get(`/api/teams/${teamId}/members`);
  expect(answer.status()).toBe(200);
  return (await answer.json()) as TeamPerson[];
}

/** Sets the server up with the team: `request` is its owner, the page signed in as Cleo. */
export async function makeTeamOfThree(page: Page, request: APIRequestContext): Promise<string> {
  await setUpThroughApi(request);
  await openSignUpThroughApi(request, true);
  const teamId = await createTeam(request, teamName);
  for (const [person, role] of [
    [member, "member"],
    [cleo, "admin"],
  ] as const) {
    await signUpInPage(page, person);
    await joinTeam(request, page.request, teamId, { email: person.email, role });
  }
  return teamId;
}
