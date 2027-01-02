// The client of the accounts' endpoints on a fake `fetch` (SV-10.1, SV-10.3, SV-10.4).
import { expect, test } from "vitest";

import { AuthRequestError, unexpectedAnswerCode } from "./server-api-request.ts";
import { UsersClient } from "./users-client.ts";

function clientAnswering(answer: () => Response) {
  const requests: { method: string | undefined; path: string; body: unknown }[] = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ method: init?.method, path: String(input), body: init?.body });
    return answer();
  }) as typeof fetch;
  const messages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
  return { requests, client: new UsersClient(messages, fetchFunction) };
}

const answering = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 });

test("SV-10.1 AC-07.6 a page is asked for with the search and the cursor, and has the page's names", async () => {
  const { client, requests } = clientAnswering(
    answering({
      users: [
        {
          id: "ada",
          name: "Ada",
          email: "ada@example.com",
          role: "admin",
          suspended: true,
          created_at: "2026-12-13T09:30:00Z",
          last_sign_in_at: null,
          avatar_id: "a1",
        },
      ],
      next_cursor: "after ada",
      last_admin_id: "grace",
    }),
  );
  expect(await client.readPage("a&b", "x_y")).toEqual({
    users: [
      {
        id: "ada",
        name: "Ada",
        email: "ada@example.com",
        role: "admin",
        isSuspended: true,
        createdAt: "2026-12-13T09:30:00Z",
        lastSignInAt: null,
        photoAddress: "/api/avatars/a1",
      },
    ],
    nextCursor: "after ada",
    lastAdminId: "grace",
  });
  await client.readPage("", null);
  expect(requests.map(({ path }) => path)).toEqual([
    "/api/instance/users?search=a%26b&cursor=x_y",
    "/api/instance/users",
  ]);
});

test("SV-10.1 an answer without accounts is refused", async () => {
  const { client } = clientAnswering(answering({}));
  const error = await client.readPage("", null).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(AuthRequestError);
  expect((error as AuthRequestError).code).toBe(unexpectedAnswerCode);
});

test("SV-10.3 SV-10.4 AC-07.7 each change goes to its own address", async () => {
  const { client, requests } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.setSuspended("a/b", true);
  await client.setSuspended("bea", false);
  await client.setRole("bea", "admin");
  await client.removePhoto("a/b");
  expect(requests).toEqual([
    { method: "PUT", path: "/api/instance/users/a%2Fb/suspension", body: undefined },
    { method: "DELETE", path: "/api/instance/users/bea/suspension", body: undefined },
    { method: "PUT", path: "/api/instance/users/bea/role", body: '{"role":"admin"}' },
    { method: "DELETE", path: "/api/instance/users/a%2Fb/avatar", body: undefined },
  ]);
});

test("SV-10.5 what a deletion would do is read, and the new owners are sent by team", async () => {
  const teams = [{ id: "shop", name: "Shop", members: [{ id: "cleo", name: "Cleo" }] }];
  const reading = clientAnswering(
    answering({ personal_diagram_count: 3, deleted_team_count: 1, ownerless_teams: teams }),
  );
  expect(await reading.client.readDeletionOutlook("bea")).toEqual({
    personalDiagramCount: 3,
    deletedTeamCount: 1,
    ownerlessTeams: teams,
  });
  const deleting = clientAnswering(() => new Response(null, { status: 204 }));
  await deleting.client.deleteUser("bea", "bea@example.com", { shop: "cleo" });
  expect([...reading.requests, ...deleting.requests]).toEqual([
    { method: "GET", path: "/api/instance/users/bea/deletion", body: undefined },
    {
      method: "DELETE",
      path: "/api/instance/users/bea",
      body: '{"confirmation":"bea@example.com","new_owners":{"shop":"cleo"}}',
    },
  ]);
  const odd = clientAnswering(answering({ personal_diagram_count: 3 }));
  await expect(odd.client.readDeletionOutlook("bea")).rejects.toMatchObject({
    code: unexpectedAnswerCode,
  });
});

test("SV-10.2 the invitations to the instance have addresses of their own", async () => {
  const invitation = { email: "fred@example.com", role: "member", expires_at: "2027-01-03" };
  const listing = clientAnswering(answering([{ ...invitation, id: "a", inviter_name: "Ada" }]));
  expect(await listing.client.listInvitations()).toEqual([
    {
      id: "a",
      email: "fred@example.com",
      role: "member",
      inviterName: "Ada",
      expiresAt: "2027-01-03",
      emailStatus: null,
    },
  ]);
  const inviting = clientAnswering(answering({ ...invitation, id: "a", link: "link" }));
  expect(await inviting.client.invite("fred@example.com")).toEqual({
    email: "fred@example.com",
    role: "member",
    expiresAt: "2027-01-03",
    link: "link",
    emailStatus: "not_sent",
  });
  const revoking = clientAnswering(() => new Response(null, { status: 204 }));
  await revoking.client.revokeInvitation("a/b");
  expect([...listing.requests, ...inviting.requests, ...revoking.requests]).toEqual([
    { method: "GET", path: "/api/instance/invitations", body: undefined },
    { method: "POST", path: "/api/instance/invitations", body: '{"email":"fred@example.com"}' },
    { method: "DELETE", path: "/api/instance/invitations/a%2Fb", body: undefined },
  ]);
});

test("TM-09.4 an invitation to the instance is sent again without a body", async () => {
  const { client, requests } = clientAnswering(
    answering({
      email: "fred@example.com",
      role: "member",
      expires_at: "2027-01-03",
      link: "new link",
      email_status: "queued",
    }),
  );
  expect(await client.sendInvitationAgain("a/b")).toMatchObject({
    link: "new link",
    emailStatus: "queued",
  });
  expect(requests).toEqual([
    { method: "POST", path: "/api/instance/invitations/a%2Fb/send-again", body: undefined },
  ]);
});
