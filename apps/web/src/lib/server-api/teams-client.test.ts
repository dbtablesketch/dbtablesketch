// The team endpoints' client on a fake `fetch`: the invitation page's requests (TM-01.3) and those of
// the team pages (TM-02.6).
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
      body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown),
    });
    return answer();
  }) as typeof fetch;
  return { client: new TeamsClient(messages, fetchFunction), sent };
}

const openedAnswer = {
  kind: "team",
  team_name: "Online shop",
  inviter_name: "Ada Admin",
  role: "admin",
  email: "bea@example.com",
  can_create_account: true,
};

test("TM-01.3 reading an invitation sends the token in the body only", async () => {
  const { client, sent } = clientAnswering(() => Response.json(openedAnswer));
  expect(await client.readInvitation(token)).toEqual({
    kind: "team",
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
  for (const answer of [{}, { ...openedAnswer, role: "owner" }, { ...openedAnswer, kind: "x" }]) {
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

  const team = { kind: "team", id: "shop-team", name: "Online shop", role: "member" };
  const accept = clientAnswering(() => Response.json(team));
  expect(await accept.client.acceptInvitation(token)).toEqual(team);
  expect(accept.sent).toEqual([
    { path: "/api/invitations/accept", method: "POST", body: { token } },
  ]);
});

test("TM-06.2 an invitation to a diagram names the diagram and the level", async () => {
  const answer = {
    kind: "diagram",
    diagram_name: "Online shop",
    level: "comment",
    inviter_name: "Ada Admin",
    email: "gus@example.com",
    can_create_account: true,
  };
  const { client } = clientAnswering(() => Response.json(answer));
  expect(await client.readInvitation(token)).toEqual({
    kind: "diagram",
    diagramName: "Online shop",
    level: "comment",
    inviterName: "Ada Admin",
    email: "gus@example.com",
    canCreateAccount: true,
  });
  const withEdit = clientAnswering(() => Response.json({ ...answer, level: "edit" }));
  await expect(withEdit.client.readInvitation(token)).rejects.toThrow("Not understood.");
});

test("SV-10.2 an invitation to the instance has only who invited whom", async () => {
  const answer = { kind: "instance", inviter_name: "Ada Admin", email: "bea@example.com" };
  const { client } = clientAnswering(() => Response.json({ ...answer, can_create_account: true }));
  expect(await client.readInvitation(token)).toEqual({
    kind: "instance",
    inviterName: "Ada Admin",
    email: "bea@example.com",
    canCreateAccount: true,
  });
});

test("TM-02.6 members and invitations are read below the team, in the app's own names", async () => {
  const members = clientAnswering(() =>
    Response.json([{ user_id: "bea", name: "Bea", email: "bea@example.com", role: "member" }]),
  );
  expect(await members.client.listMembers("shop/team")).toEqual([
    { userId: "bea", name: "Bea", email: "bea@example.com", role: "member" },
  ]);
  expect(members.sent).toEqual([
    { path: "/api/teams/shop%2Fteam/members", method: "GET", body: undefined },
  ]);

  const invitations = clientAnswering(() =>
    Response.json([
      {
        id: "invitation",
        email: "dan@example.com",
        role: "admin",
        inviter_name: "Ada",
        expires_at: "2027-01-03T10:00:00Z",
        email_status: "sent",
      },
    ]),
  );
  expect(await invitations.client.listInvitations("shop")).toEqual([
    {
      id: "invitation",
      email: "dan@example.com",
      role: "admin",
      inviterName: "Ada",
      expiresAt: "2027-01-03T10:00:00Z",
      emailStatus: "sent",
    },
  ]);
});

test("TM-02.6 each change of a team is one request below it", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json({
      user_id: "bea",
      name: "Bea",
      email: "bea@example.com",
      role: "admin",
      expires_at: "2027-01-03T10:00:00Z",
      link: "https://example.com/invite#token",
    }),
  );
  await client.createTeam("Shop");
  await client.renameTeam("shop", "Store");
  expect((await client.changeRole("shop", "bea", "admin")).userId).toBe("bea");
  await client.removeMember("shop", "bea");
  await client.leaveTeam("shop");
  expect(await client.invite("shop", "bea@example.com", "admin")).toEqual({
    email: "bea@example.com",
    role: "admin",
    expiresAt: "2027-01-03T10:00:00Z",
    link: "https://example.com/invite#token",
    emailStatus: "not_sent",
  });
  await client.revokeInvitation("shop", "invitation");
  await client.deleteTeam("shop", "Store");
  expect(sent).toEqual([
    { path: "/api/teams", method: "POST", body: { name: "Shop" } },
    { path: "/api/teams/shop", method: "PATCH", body: { name: "Store" } },
    { path: "/api/teams/shop/members/bea", method: "PATCH", body: { role: "admin" } },
    { path: "/api/teams/shop/members/bea", method: "DELETE", body: undefined },
    { path: "/api/teams/shop/members/me", method: "DELETE", body: undefined },
    {
      path: "/api/teams/shop/invitations",
      method: "POST",
      body: { email: "bea@example.com", role: "admin" },
    },
    { path: "/api/teams/shop/invitations/invitation", method: "DELETE", body: undefined },
    { path: "/api/teams/shop", method: "DELETE", body: { confirmation: "Store" } },
  ]);
});

test("TM-01.8 the team's diagrams are counted from its list, and another answer is not understood", async () => {
  const { client, sent } = clientAnswering(() => Response.json([{}, {}, {}]));
  expect(await client.countTeamDiagrams("shop")).toBe(3);
  expect(sent[0]?.path).toBe("/api/diagrams?team_id=shop");
  const broken = clientAnswering(() => Response.json({}));
  await expect(broken.client.countTeamDiagrams("shop")).rejects.toThrow("Not understood.");
});

test("TM-04.4 a team's groups come with the people in them", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json([
      {
        id: "backend",
        name: "Backend",
        default_level: null,
        is_everyone: false,
        member_user_ids: ["bea"],
      },
    ]),
  );
  expect(await client.listGroups("shop")).toEqual([
    {
      id: "backend",
      name: "Backend",
      isEveryone: false,
      memberUserIds: ["bea"],
      defaultLevel: null,
      diagramCount: null,
    },
  ]);
  expect(sent[0]?.path).toBe("/api/teams/shop/groups");
});

test("TM-05.6 a group's requests name the team, the group and the person", async () => {
  const { client, sent } = clientAnswering(() => Response.json({}));
  await client.createGroup("shop", "Backend", null);
  await client.changeGroup("shop", "backend", { name: "Servers" });
  // None is sent as null, which is not the same as leaving the level out.
  await client.changeGroup("shop", "backend", { defaultLevel: null });
  expect(sent).toEqual([
    {
      path: "/api/teams/shop/groups",
      method: "POST",
      body: { name: "Backend", default_level: null },
    },
    { path: "/api/teams/shop/groups/backend", method: "PATCH", body: { name: "Servers" } },
    { path: "/api/teams/shop/groups/backend", method: "PATCH", body: { default_level: null } },
  ]);

  const { client: emptyClient, sent: sentWithoutAnswer } = clientAnswering(
    () => new Response(null, { status: 204 }),
  );
  await emptyClient.addGroupMember("shop", "backend", "bea");
  await emptyClient.removeGroupMember("shop", "backend", "bea");
  await emptyClient.deleteGroup("shop", "backend");
  expect(sentWithoutAnswer.map(({ path, method }) => `${method} ${path}`)).toEqual([
    "PUT /api/teams/shop/groups/backend/members/bea",
    "DELETE /api/teams/shop/groups/backend/members/bea",
    "DELETE /api/teams/shop/groups/backend",
  ]);
});

test("TM-09.4 sending an invitation again is a request below it, without a body", async () => {
  const link = "https://example.com/invite#new-token";
  const { client, sent } = clientAnswering(() =>
    Response.json({
      id: "one/two",
      email: "bea@example.com",
      role: "member",
      expires_at: "2027-01-03T10:00:00Z",
      link,
      email_status: "queued",
    }),
  );
  expect(await client.sendInvitationAgain("shop", "one/two")).toMatchObject({
    email: "bea@example.com",
    link,
    emailStatus: "queued",
  });
  expect(sent).toEqual([
    { path: "/api/teams/shop/invitations/one%2Ftwo/send-again", method: "POST", body: undefined },
  ]);
});

test("TM-10.4 a member from the provider is read as one, and nobody else", async () => {
  const bea = { user_id: "bea", name: "Bea", email: "bea@example.com", role: "member" };
  const { client } = clientAnswering(() =>
    Response.json([
      { ...bea, is_from_provider: true },
      { ...bea, is_from_provider: false },
    ]),
  );
  const [fromProvider, byHand] = await client.listMembers("shop");
  expect(fromProvider?.isFromProvider).toBe(true);
  expect(byHand).not.toHaveProperty("isFromProvider");
});

test("AC-07.6 a member with a photo is read with its address, and nobody else", async () => {
  const bea = { user_id: "bea", name: "Bea", email: "bea@example.com", role: "member" };
  const { client } = clientAnswering(() =>
    Response.json([{ ...bea, avatar_id: "a1" }, { ...bea, avatar_id: null }, bea]),
  );
  const [withPhoto, ...withoutPhoto] = await client.listMembers("shop");
  expect(withPhoto?.photoAddress).toBe("/api/avatars/a1");
  for (const member of withoutPhoto) {
    expect(member).not.toHaveProperty("photoAddress");
  }
});
