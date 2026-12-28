// Connecting, disconnecting and signing in again on fake requests (TM-08.6, TM-08.9).
import { expect, test, vi } from "vitest";

import type { AccountUser } from "#lib/server-api/account-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import {
  AccountProviderState,
  type AccountProviderPorts,
} from "./account-provider-state.svelte.ts";

const account: AccountUser = {
  id: "bea",
  name: "Bea",
  email: "bea@example.com",
  role: "member",
  email_confirmed: true,
  has_password: true,
  provider_connected: false,
  teams_from_provider: [],
};
const providerAddress = "https://login.example.com/authorize";
const password = "correct horse ".repeat(2);

const refusal = (code: string, status: number, retryAfterSeconds: number | null = null) =>
  new AuthRequestError({ code, status, message: `refused: ${code}`, retryAfterSeconds });

async function loadedState(
  changes: Partial<AccountProviderPorts> = {},
  facts: Partial<AccountUser> = {},
  isPasswordSignInOn = true,
) {
  const ports = {
    readAccount: vi.fn(async () => ({ ...account, ...facts })),
    readPublicInstance: vi.fn(async () => ({ providerName: "Example", isPasswordSignInOn })),
    connect: vi.fn(async () => providerAddress),
    signInAgain: vi.fn(async () => providerAddress),
    disconnect: vi.fn(async () => {}),
    leaveTo: vi.fn(),
    onSignedOut: vi.fn(),
    ...changes,
  };
  const state = new AccountProviderState(ports, {
    unexpectedAnswer: "Not understood.",
    signInAgainIn: (seconds) => `Again in ${seconds}.`,
  });
  await state.load();
  return { state, ports };
}

test("TM-08.6 Connect asks for the way with the password and leaves once it is given", async () => {
  const { state, ports } = await loadedState();
  const beforeLeaving = vi.fn(() => expect(ports.leaveTo).not.toHaveBeenCalled());
  await state.connect(password, beforeLeaving);
  expect(ports.connect).toHaveBeenCalledWith(password);
  expect(beforeLeaving).toHaveBeenCalledOnce();
  expect(ports.leaveTo).toHaveBeenCalledWith(providerAddress);
  expect(state.isBusy).toBe(false);
});

test("TM-08.6 a refused Connect stays, with a wrong password at its field", async () => {
  const connect = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(refusal("wrong_password", 422))
    .mockRejectedValueOnce(refusal("too_many_sign_ins", 429, 60))
    .mockRejectedValueOnce(refusal("sign_in_failed", 401));
  const { state, ports } = await loadedState({ connect });
  const beforeLeaving = vi.fn();
  await state.connect(password, beforeLeaving);
  expect([state.passwordError, state.problem]).toEqual(["refused: wrong_password", null]);
  await state.connect(password, beforeLeaving);
  expect([state.passwordError, state.problem]).toEqual([
    null,
    ["refused: too_many_sign_ins", "Again in 60."],
  ]);
  // The provider cannot be asked: that is no session that ended.
  await state.connect(password, beforeLeaving);
  expect(state.problem).toEqual(["refused: sign_in_failed"]);
  expect(ports.onSignedOut).not.toHaveBeenCalled();
  expect(beforeLeaving).not.toHaveBeenCalled();
  expect(ports.leaveTo).not.toHaveBeenCalled();
});

test("TM-08.6 Disconnect ends the connection and its teams on the page", async () => {
  const { state } = await loadedState(
    {},
    { provider_connected: true, teams_from_provider: ["Shop"] },
  );
  expect(await state.disconnect(password)).toBe(true);
  expect(state.isConnected).toBe(false);
  expect(state.account?.teams_from_provider).toEqual([]);
});

test("TM-08.6 TM-08.8 who could not sign in otherwise cannot disconnect", async () => {
  const withPassword = await loadedState();
  expect(withPassword.state.canDisconnect(false)).toBe(true);
  const withoutPassword = await loadedState({}, { has_password: false });
  expect(withoutPassword.state.canDisconnect(true)).toBe(false);
  const passwordsOff = await loadedState({}, {}, false);
  expect(passwordsOff.state.canDisconnect(false)).toBe(false);
  expect(passwordsOff.state.canDisconnect(true)).toBe(true);
});

test("TM-08.9 signing in again leaves for the provider", async () => {
  const { state, ports } = await loadedState({}, { has_password: false });
  expect(state.hasPassword).toBe(false);
  const beforeLeaving = vi.fn();
  await state.signInAgain(beforeLeaving);
  expect(beforeLeaving).toHaveBeenCalledOnce();
  expect(ports.leaveTo).toHaveBeenCalledWith(providerAddress);
});

test("TM-08.6 a session that ended signs in again, and a failed answer says so", async () => {
  const signedOut = await loadedState({
    readAccount: async () => {
      throw refusal("unauthenticated", 401);
    },
  });
  expect(signedOut.ports.onSignedOut).toHaveBeenCalledOnce();
  const failed = await loadedState({
    readAccount: async () => {
      throw refusal("unreachable", 0);
    },
  });
  expect(failed.state.hasLoadFailed).toBe(true);
  expect(failed.state.hasPassword).toBe(true);
});
