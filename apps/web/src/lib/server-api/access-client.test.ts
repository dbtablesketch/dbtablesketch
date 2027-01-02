// The access endpoints' client on a fake `fetch` (TM-04.1, TM-04.3, TM-06.1, TM-06.5).
import { expect, test } from "vitest";

import { AccessClient } from "./access-client.ts";

const messages = { unreachable: "No answer.", unexpectedAnswer: "Not understood." };

type SentRequest = { path: string; method: string; body: unknown };

function clientAnswering(answer: () => Response) {
  const sent: SentRequest[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    sent.push({
      path: String(path),
      method: init?.method ?? "GET",
      body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown),
    });
    return answer();
  }) as typeof fetch;
  return { client: new AccessClient(messages, fetchFunction), sent };
}

test("TM-04.3 AC-07.6 the list says what each person really has and where it comes from", async () => {
  const person = { name: "Bea", email: "bea@example.com", is_guest: false };
  const { client, sent } = clientAnswering(() =>
    Response.json({
      team_id: "shop",
      managers: [
        {
          ...person,
          user_id: "ada",
          granted_level: null,
          level: "admin",
          source: { kind: "team_role", role: "owner" },
        },
      ],
      people: [
        {
          ...person,
          user_id: "bea",
          granted_level: "view",
          level: "edit",
          source: { kind: "group", group_id: "everyone", name: "Everyone" },
          avatar_id: "a1",
        },
      ],
      groups: [{ group_id: "everyone", name: "Everyone", is_everyone: true, level: "edit" }],
      invitations: [
        {
          id: "invitation",
          email: "gus@example.com",
          level: "view",
          inviter_name: "Ada",
          expires_at: "2027-01-03T10:00:00Z",
          email_status: "not_sent",
        },
      ],
    }),
  );
  const shownPerson = { name: "Bea", email: "bea@example.com", isGuest: false };
  expect(await client.readAccessList("a diagram")).toEqual({
    teamId: "shop",
    managers: [
      {
        ...shownPerson,
        userId: "ada",
        grantedLevel: null,
        level: "admin",
        source: { kind: "team_role", role: "owner" },
      },
    ],
    people: [
      {
        ...shownPerson,
        userId: "bea",
        grantedLevel: "view",
        level: "edit",
        source: { kind: "group", groupId: "everyone", name: "Everyone" },
        photoAddress: "/api/avatars/a1",
      },
    ],
    groups: [{ groupId: "everyone", name: "Everyone", isEveryone: true, level: "edit" }],
    invitations: [
      {
        id: "invitation",
        email: "gus@example.com",
        level: "view",
        inviterName: "Ada",
        expiresAt: "2027-01-03T10:00:00Z",
        emailStatus: "not_sent",
      },
    ],
  });
  expect(sent).toEqual([
    { path: "/api/diagrams/a%20diagram/access", method: "GET", body: undefined },
  ]);
});

test("TM-04.3 an answer without a list is not understood", async () => {
  for (const answer of [
    null,
    {},
    { managers: [], people: [] },
    { managers: [], people: [], groups: [] },
  ]) {
    const { client } = clientAnswering(() => Response.json(answer));
    await expect(client.readAccessList("shop")).rejects.toThrow("Not understood.");
  }
});

test("TM-04.4 a level is given to a person and to a group, and taken away", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.setLevel("shop", { kind: "person", id: "bea" }, "comment");
  await client.setLevel("shop", { kind: "group", id: "backend" }, "edit");
  await client.removeAccess("shop", { kind: "person", id: "bea" });
  await client.removeAccess("shop", { kind: "group", id: "backend" });
  expect(sent).toEqual([
    { path: "/api/diagrams/shop/access/users/bea", method: "PUT", body: { level: "comment" } },
    { path: "/api/diagrams/shop/access/groups/backend", method: "PUT", body: { level: "edit" } },
    { path: "/api/diagrams/shop/access/users/bea", method: "DELETE", body: undefined },
    { path: "/api/diagrams/shop/access/groups/backend", method: "DELETE", body: undefined },
  ]);
});

test("TM-06.1 TM-06.5 a guest is invited to the diagram, and the invitation is revoked", async () => {
  const link = "https://example.com/invite#token";
  const made = clientAnswering(() =>
    Response.json(
      { id: "one", email: "gus@example.com", level: "comment", expires_at: "later", link },
      { status: 201 },
    ),
  );
  expect(await made.client.invite("a diagram", "gus@example.com", "comment")).toEqual({
    email: "gus@example.com",
    link,
    emailStatus: "not_sent",
  });
  expect(made.sent).toEqual([
    {
      path: "/api/diagrams/a%20diagram/invitations",
      method: "POST",
      body: { email: "gus@example.com", level: "comment" },
    },
  ]);

  const revoked = clientAnswering(() => new Response(null, { status: 204 }));
  await revoked.client.revokeInvitation("shop", "one/two");
  expect(revoked.sent).toEqual([
    { path: "/api/diagrams/shop/invitations/one%2Ftwo", method: "DELETE", body: undefined },
  ]);
});

test("TM-09.4 a guest's invitation is sent again without a body", async () => {
  const link = "https://example.com/invite#new-token";
  const { client, sent } = clientAnswering(() =>
    Response.json({ id: "one", email: "gus@example.com", link, email_status: "queued" }),
  );
  expect(await client.sendInvitationAgain("a diagram", "one/two")).toEqual({
    email: "gus@example.com",
    link,
    emailStatus: "queued",
  });
  expect(sent).toEqual([
    {
      path: "/api/diagrams/a%20diagram/invitations/one%2Ftwo/send-again",
      method: "POST",
      body: undefined,
    },
  ]);
});
