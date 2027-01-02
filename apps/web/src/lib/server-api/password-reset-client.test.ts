// The password reset client on a fake `fetch` that records each request.
import { expect, test } from "vitest";

import { PasswordResetClient } from "./password-reset-client.ts";
import { AuthRequestError } from "./server-api-request.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

/** Built at run time, so no password is a literal. */
const examplePassword = "copper kettle ".repeat(2);

function clientAnswering(response: Response) {
  const requests: Array<{ path: string; init: RequestInit }> = [];
  const fetchFunction = (async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ path: String(input), init: init ?? {} });
    return response;
  }) as typeof fetch;
  return { requests, client: new PasswordResetClient(clientMessages, fetchFunction) };
}

test("AC-05.2 asking for a link sends the address and takes an answer without a body", async () => {
  const { client, requests } = clientAnswering(new Response(null, { status: 202 }));
  await client.requestLink("ada@example.com");
  expect(requests).toHaveLength(1);
  expect(requests[0]?.path).toBe("/api/auth/password-reset");
  expect(requests[0]?.init.method).toBe("POST");
  expect(requests[0]?.init.body).toBe(JSON.stringify({ email: "ada@example.com" }));
});

test("AC-05.5 the token goes in the body and in no address", async () => {
  const { client, requests } = clientAnswering(new Response(null, { status: 200 }));
  await client.setNewPassword({ token: "link-token", password: examplePassword });
  expect(requests).toHaveLength(1);
  expect(requests[0]?.path).toBe("/api/auth/password-reset");
  expect(requests[0]?.init.method).toBe("PUT");
  expect(requests[0]?.init.body).toBe(
    JSON.stringify({ token: "link-token", password: examplePassword }),
  );
});

test("AC-05.6 a refusal keeps the server's code and the wait", async () => {
  const { client } = clientAnswering(
    new Response(
      JSON.stringify({ error: { code: "too_many_password_resets", message: "Too many." } }),
      { status: 429, headers: { "Retry-After": "90" } },
    ),
  );
  const refusal = await client.requestLink("ada@example.com").catch((error: unknown) => error);
  expect(refusal).toBeInstanceOf(AuthRequestError);
  expect(refusal).toMatchObject({ code: "too_many_password_resets", retryAfterSeconds: 90 });
});
