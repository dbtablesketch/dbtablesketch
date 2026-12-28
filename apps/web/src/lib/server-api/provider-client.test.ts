// The requests that lead to the sign-in provider (TM-08), on a fake `fetch`.
import { expect, test } from "vitest";

import { ProviderClient, providerSignInAddress } from "./provider-client.ts";
import { unexpectedAnswerCode } from "./server-api-request.ts";

const providerAddress = "https://login.example.com/authorize?state=one";
/** Built at run time, so no password is a literal. */
const currentPassword = "correct horse ".repeat(2);

function clientAnswering(answer: () => Response) {
  const sent: { path: string; body: unknown }[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ path: String(path), body: JSON.parse(String(init?.body)) });
    return answer();
  }) as typeof fetch;
  const messages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };
  return { sent, client: new ProviderClient(messages, fetchFunction) };
}

test("TM-08.2 the button's address keeps the page asked for", () => {
  expect(providerSignInAddress(null)).toBe("/api/auth/oidc/start");
  expect(providerSignInAddress("/d/some-id?view=code&x=1")).toBe(
    "/api/auth/oidc/start?next=%2Fd%2Fsome-id%3Fview%3Dcode%26x%3D1",
  );
});

test("TM-08.5 TM-08.6 TM-08.9 each way answers the provider's address, with its secrets in the body", async () => {
  const { client, sent } = clientAnswering(() =>
    Response.json({ provider_address: providerAddress }),
  );
  expect(await client.startWithInvitation("the-token", "/invite")).toBe(providerAddress);
  expect(await client.connect(currentPassword)).toBe(providerAddress);
  expect(await client.signInAgain("/settings/account")).toBe(providerAddress);
  expect(sent).toEqual([
    { path: "/api/auth/oidc/start", body: { invitation_token: "the-token", next: "/invite" } },
    { path: "/api/auth/oidc/connect", body: { current_password: currentPassword } },
    { path: "/api/auth/oidc/sign-in-again", body: { next: "/settings/account" } },
  ]);
});

test("TM-08.6 an answer without a web address opens nothing", async () => {
  for (const answer of [{}, { provider_address: "javascript:alert(1)" }]) {
    const { client } = clientAnswering(() => Response.json(answer));
    await expect(client.connect(currentPassword)).rejects.toMatchObject({
      code: unexpectedAnswerCode,
    });
  }
});

test("TM-08.6 Disconnect sends the password and expects no answer", async () => {
  const { client, sent } = clientAnswering(() => new Response(null, { status: 204 }));
  await client.disconnect(currentPassword);
  expect(sent).toEqual([
    { path: "/api/auth/oidc/disconnect", body: { current_password: currentPassword } },
  ]);
});
