// The team endpoints' client on a fake `fetch`: the invitation page's requests (TM-01.3).
import { expect, test } from "vitest";

import { TeamsClient } from "./teams-client.ts";

const messages = { unreachable: "No answer.", unexpectedAnswer: "Not understood." };
const token = "a-token-of-a-link";

type SentRequest = { path: string; method: string; body: unknown };

function clientAnswering(answer: () => Response) {
  const sent: SentRequest[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      path: String(path),
      method: init?.method ?? "GET",
      body: JSON.parse(String(init?.body)) as unknown,
    });
    return answer();
  }) as typeof fetch;
  return { client: new TeamsClient(messages, fetchFunction), sent };
}

const openedAnswer = {
  team_name: "Online shop",
  inviter_name: "Ada Admin",
  role: "admin",
  email: "bea@example.com",
  can_create_account: true,
};

test("TM-01.3 reading an invitation sends the token in the body only", async () => {
  const { client, sent } = clientAnswering(() => Response.json(openedAnswer));
  expect(await client.readInvitation(token)).toEqual({
    teamName: "Online shop",
    inviterName: "Ada Admin",
    role: "admin",
    email: "bea@example.com",
    canCreateAccount: true,
  });
  expect(sent).toEqual([{ path: "/api/invitations/read", method: "POST", body: { token } }]);
});

test("TM-01.5 an answer that does not say accounts can be made reads as closed", async () => {
  const { client } = clientAnswering(() =>
    Response.json({ ...openedAnswer, can_create_account: undefined }),
  );
  expect((await client.readInvitation(token)).canCreateAccount).toBe(false);
});

test("TM-01.3 an answer without an invitation is not understood", async () => {
  for (const answer of [{}, { ...openedAnswer, role: "owner" }]) {
    const { client } = clientAnswering(() => Response.json(answer));
    await expect(client.readInvitation(token)).rejects.toThrow("Not understood.");
  }
});

test("TM-01.5 making the account sends no email, and joining sends the token in the body", async () => {
  const user = { id: "bea", name: "Bea", email: "bea@example.com", role: "member" };
  const signUp = clientAnswering(() => Response.json({ user }, { status: 201 }));
  const details = { token, name: "Bea", password: "battery staple ".repeat(2) };
  expect(await signUp.client.signUpWithInvitation(details)).toEqual(user);
  expect(signUp.sent).toEqual([
    { path: "/api/invitations/sign-up", method: "POST", body: details },
  ]);

  const team = { id: "shop-team", name: "Online shop", role: "member" };
  const accept = clientAnswering(() => Response.json(team));
  expect(await accept.client.acceptInvitation(token)).toEqual(team);
  expect(accept.sent).toEqual([
    { path: "/api/invitations/accept", method: "POST", body: { token } },
  ]);
});
