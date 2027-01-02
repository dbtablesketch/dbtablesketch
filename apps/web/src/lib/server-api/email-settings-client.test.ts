// The email settings client on a fake `fetch` that records each request.
import { expect, test } from "vitest";

import { EmailSettingsClient } from "./email-settings-client.ts";

const clientMessages = { unreachable: "No connection.", unexpectedAnswer: "Odd answer." };

const wireSettings = {
  enabled: true,
  problem: "password_required",
  host: "smtp.example.com",
  port: 465,
  security: "tls",
  username: "diagrams",
  password_set: false,
  sender_address: "diagrams@example.com",
  sender_name: "Diagrams",
  public_url_set: true,
  set_by_environment: ["enabled", "host", "a_later_field"],
};

function clientAnswering(status: number, body: unknown) {
  const requests: { method: string; path: string; body: unknown }[] = [];
  const fetchFunction = (async (path: RequestInfo | URL, init?: RequestInit) => {
    requests.push({
      method: init?.method ?? "GET",
      path: String(path),
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null,
    });
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { client: new EmailSettingsClient(clientMessages, fetchFunction), requests };
}

test("SV-11.3 the settings are read with the fields the environment sets", async () => {
  const { client, requests } = clientAnswering(200, wireSettings);
  expect(await client.readSettings()).toEqual({
    isEnabled: true,
    problem: "password_required",
    host: "smtp.example.com",
    port: 465,
    security: "tls",
    username: "diagrams",
    isPasswordSet: false,
    senderAddress: "diagrams@example.com",
    senderName: "Diagrams",
    isPublicUrlSet: true,
    fieldsSetByEnvironment: ["isEnabled", "host"],
  });
  expect(requests).toEqual([{ method: "GET", path: "/api/instance/email", body: null }]);
});

test("SV-11.1 a save sends only the changed fields under the server's names", async () => {
  const { client, requests } = clientAnswering(200, wireSettings);
  await client.saveSettings({ isEnabled: false, port: null, senderName: "" });
  expect(requests).toEqual([
    {
      method: "PUT",
      path: "/api/instance/email",
      body: { enabled: false, port: null, sender_name: "" },
    },
  ]);
});

test("SV-11.4 the test mail answers its recipient, or fails with the step and the reply", async () => {
  const sent = clientAnswering(200, { recipient: "ada@example.com" });
  expect(await sent.client.sendTestMail()).toBe("ada@example.com");
  expect(sent.requests).toEqual([{ method: "POST", path: "/api/instance/email/test", body: null }]);

  const error = { code: "email_failed", message: "Refused.", step: "send", reply: "550 No" };
  const failed = clientAnswering(502, { error });
  await expect(failed.client.sendTestMail()).rejects.toMatchObject({
    code: "email_failed",
    message: "Refused.",
    details: { step: "send", reply: "550 No" },
  });
});
