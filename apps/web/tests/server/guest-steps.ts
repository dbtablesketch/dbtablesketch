// Shared steps of the tests with a guest on one diagram (TM-06).
import type { APIRequestContext, Page } from "@playwright/test";

import { expect } from "./server-fixture";
import { cleo } from "./team-steps";

export const tokenOf = (link: string) => new URL(link).hash.slice(1);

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
    data: { token: tokenOf(link) },
  });
  expect(accepted.status()).toBe(200);
}
