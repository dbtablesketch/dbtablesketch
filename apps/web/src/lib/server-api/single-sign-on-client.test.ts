// The single sign-on client on a fake `fetch` that records each request.
import { expect, test } from "vitest";

import { SingleSignOnClient } from "./single-sign-on-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

const wireSettings = {
  problem: "client_secret_required",
  issuer: "https://login.example.com",
  client_id: "diagrams",
  client_secret_set: false,
  button_name: "Example",
  sso_creates_accounts: true,
  required_claim: "department",
  required_claim_value: "design",
  sso_groups_claim: "groups",
  sso_session_hours: 12,
  password_sign_in: false,
  people_not_connected: 3,
  public_url_set: true,
  redirect_address: "https://diagrams.example.com/api/auth/oidc/callback",
  set_by_environment: ["issuer", "password_sign_in", "a_later_field"],
};

function clientAnswering(status: number, body: unknown) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      method: init?.method ?? "GET",
      path: String(path),
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null,
    });
    return new Response(status === 204 ? null : JSON.stringify(body), { status });
  }) as typeof fetch;
  return { client: new SingleSignOnClient(clientMessages, fetchFunction), requests };
}

test("TM-08.1 the settings are read with the fields the environment sets", async () => {
  const { client, requests } = clientAnswering(200, wireSettings);
  expect(await client.readSettings()).toEqual({
    problem: "client_secret_required",
    issuer: "https://login.example.com",
    clientId: "diagrams",
    isClientSecretSet: false,
    buttonName: "Example",
    createsAccounts: true,
    requiredClaim: "department",
    requiredClaimValue: "design",
    groupsClaim: "groups",
    sessionHours: 12,
    isPasswordSignInOn: false,
    peopleNotConnected: 3,
    redirectAddress: "https://diagrams.example.com/api/auth/oidc/callback",
    fieldsSetByEnvironment: ["issuer", "isPasswordSignInOn"],
  });
  expect(requests).toEqual([{ method: "GET", path: "/api/instance/single-sign-on", body: null }]);
});

test("TM-08.1 a save sends only the changed fields under the server's names", async () => {
  const { client, requests } = clientAnswering(200, wireSettings);
  await client.saveSettings({ issuer: "", groupsClaim: "roles", isPasswordSignInOn: true });
  expect(requests).toEqual([
    {
      method: "PUT",
      path: "/api/instance/single-sign-on",
      body: { issuer: "", sso_groups_claim: "roles", password_sign_in: true },
    },
  ]);
});

test("TM-10.1 TM-10.6 a team's values are listed, added and removed, never in an address", async () => {
  const listing = clientAnswering(200, [{ value: "/staff/leads", role: "admin" }]);
  expect(await listing.client.listClaimValues("team 1")).toEqual([
    { value: "/staff/leads", role: "admin" },
  ]);
  const adding = clientAnswering(201, { value: "/staff/leads", role: "admin" });
  await adding.client.addClaimValue("team 1", { value: "/staff/leads", role: "admin" });
  const removing = clientAnswering(204, null);
  await removing.client.removeClaimValue("team 1", "/staff/leads");
  const path = "/api/teams/team%201/claim-values";
  expect([...listing.requests, ...adding.requests, ...removing.requests]).toEqual([
    { method: "GET", path, body: null },
    { method: "POST", path, body: { value: "/staff/leads", role: "admin" } },
    { method: "DELETE", path, body: { value: "/staff/leads" } },
  ]);
});
