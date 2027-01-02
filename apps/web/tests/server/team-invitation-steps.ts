// Shared steps of the invitation page's tests (TM-01.3): a team of the admin and an invitation.
import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { member } from "./account-steps";
import { expect } from "./server-fixture";

export const teamName = "Online shop";

export type MadeInvitation = {
  teamId: string;
  /** The link to give away, with the token after its `#`. */
  link: string;
  token: string;
};

/** Makes a team as the admin and invites the email into it; `request` holds the admin's cookie. */
export async function inviteThroughApi(
  request: APIRequestContext,
  email: string = member.email,
): Promise<MadeInvitation> {
  const teamAnswer = await request.post("/api/teams", { data: { name: teamName } });
  expect(teamAnswer.status()).toBe(201);
  const { id: teamId } = (await teamAnswer.json()) as { id: string };
  const invitationAnswer = await request.post(`/api/teams/${teamId}/invitations`, {
    data: { email, role: "member" },
  });
  expect(invitationAnswer.status()).toBe(201);
  const { link } = (await invitationAnswer.json()) as { link: string };
  const token = new URL(link).hash.slice(1);
  expect(token).not.toBe("");
  return { teamId, link, token };
}

/** The emails in the team, read as its owner. */
export async function teamEmails(request: APIRequestContext, teamId: string): Promise<string[]> {
  const answer = await request.get(`/api/teams/${teamId}/members`);
  expect(answer.status()).toBe(200);
  const members = (await answer.json()) as { email: string }[];
  return members.map(({ email }) => email).sort();
}

/** Every address and `Referer` the page's requests held from now on. */
export function recordAddresses(page: Page): string[] {
  const addresses: string[] = [];
  page.on("request", (request) => {
    addresses.push(request.url(), request.headers().referer ?? "");
  });
  return addresses;
}

/** What the page tells about the invitation, by its label. */
export function invitationDetail(page: Page, label: string): Locator {
  return page.locator("dl > div").filter({ hasText: label }).locator("dd");
}
