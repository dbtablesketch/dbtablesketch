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

test("SV-10.1 a page is asked for with the search and the cursor, and has the page's names", async () => {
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

test("SV-10.3 SV-10.4 each change goes to its own address", async () => {
  const { client, requests } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.setSuspended("a/b", true);
  await client.setSuspended("bea", false);
  await client.setRole("bea", "admin");
  expect(requests).toEqual([
    { method: "PUT", path: "/api/instance/users/a%2Fb/suspension", body: undefined },
    { method: "DELETE", path: "/api/instance/users/bea/suspension", body: undefined },
    { method: "PUT", path: "/api/instance/users/bea/role", body: '{"role":"admin"}' },
  ]);
});
