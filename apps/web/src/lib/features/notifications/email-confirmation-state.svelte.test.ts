// Whether an email is confirmed, and sending the mail for it, on fake requests (AC-06.1).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { EmailConfirmationState } from "./email-confirmation-state.svelte.ts";

const account = {
  id: "bea",
  name: "Bea",
  email: "bea@example.com",
  role: "member",
  email_confirmed: false,
  has_password: true,
  provider_connected: false,
  teams_from_provider: [],
};

function refusal(code: string, status: number, retryAfterSeconds: number | null = null) {
  return new AuthRequestError({ code, message: `Refused: ${code}.`, status, retryAfterSeconds });
}

async function loadedState(sendRefusal?: AuthRequestError) {
  const ports = {
    readAccount: vi.fn(async () => account),
    sendConfirmation: vi.fn(async () => {
      if (sendRefusal !== undefined) {
        throw sendRefusal;
      }
    }),
    onSignedOut: vi.fn(),
  };
  const state = new EmailConfirmationState(ports);
  await state.load();
  return { state, ports };
}

test("AC-06.1 the mail is sent once for two presses, and said to be on its way", async () => {
  const { state, ports } = await loadedState();
  expect(state.isSent).toBe(false);
  await Promise.all([state.send(), state.send()]);
  expect(ports.sendConfirmation).toHaveBeenCalledOnce();
  expect(state.isSent).toBe(true);
  expect(state.isSending).toBe(false);
});

test("AC-06.2 another email is not confirmed and has no mail on its way", async () => {
  const { state } = await loadedState();
  await state.send();
  // A change of the name leaves the mail as it is.
  state.follow({ ...account, name: "Beatrice" });
  expect(state.isSent).toBe(true);
  state.follow({ ...account, email: "beatrice@example.com" });
  expect(state.isSent).toBe(false);
  expect(state.account?.email).toBe("beatrice@example.com");
});

test("AC-06.1 too many mails say when to try again", async () => {
  const { state } = await loadedState(refusal("too_many_email_confirmations", 429, 600));
  await state.send();
  expect(state.isSent).toBe(false);
  expect(state.problem).toEqual([
    "Refused: too_many_email_confirmations.",
    "You can try again in 10 minutes.",
  ]);
});

test("AC-06.1 an email confirmed in another tab shows as confirmed", async () => {
  const { state } = await loadedState(refusal("email_already_confirmed", 409));
  await state.send();
  expect(state.account?.email_confirmed).toBe(true);
  expect(state.problem).toBeNull();
});

test("AC-06.1 a session that ended leads to signing in", async () => {
  const { state, ports } = await loadedState(refusal("unauthenticated", 401));
  await state.send();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
  expect(state.problem).toBeNull();
});
