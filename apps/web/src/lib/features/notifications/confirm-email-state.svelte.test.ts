// The page of a confirmation link on fake requests (AC-06.1).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { ConfirmEmailState } from "./confirm-email-state.svelte.ts";

const user = { id: "bea", name: "Bea", email: "bea@example.com", role: "member" };

function refusal(code: string, status: number) {
  return new AuthRequestError({ code, message: `Refused: ${code}.`, status });
}

function stateWith({
  signedInUser = user,
  confirmRefusal,
  signOutRefusal,
}: {
  signedInUser?: typeof user | null;
  confirmRefusal?: AuthRequestError;
  signOutRefusal?: AuthRequestError;
} = {}) {
  const ports = {
    currentUser: vi.fn(async () => signedInUser),
    confirmEmail: vi.fn<(token: string) => Promise<void>>(async () => {
      if (confirmRefusal !== undefined) {
        throw confirmRefusal;
      }
    }),
    signOut: vi.fn(async () => {
      if (signOutRefusal !== undefined) {
        throw signOutRefusal;
      }
    }),
    forgetToken: vi.fn(),
    onSignedOut: vi.fn(),
  };
  return { state: new ConfirmEmailState(ports), ports };
}

test("AC-06.1 the link confirms the signed-in account's email, and its token is forgotten", async () => {
  const { state, ports } = stateWith();
  await state.open("link-token");
  expect(ports.confirmEmail).toHaveBeenCalledExactlyOnceWith("link-token");
  expect(state.view).toEqual({ kind: "confirmed", email: user.email });
  expect(ports.forgetToken).toHaveBeenCalledOnce();
});

test("AC-06.1 signed out nothing is confirmed and the link is kept", async () => {
  const { state, ports } = stateWith({ signedInUser: null });
  await state.open("link-token");
  expect(state.view).toEqual({ kind: "signed-out" });
  expect(ports.confirmEmail).not.toHaveBeenCalled();
  expect(ports.forgetToken).not.toHaveBeenCalled();
});

test("AC-06.1 a link that does not work for this account is kept for the right one", async () => {
  const { state, ports } = stateWith({ confirmRefusal: refusal("confirmation_not_found", 404) });
  await state.open("link-token");
  expect(state.view).toEqual({ kind: "not-working", email: user.email });
  await state.useOtherAccount();
  expect(ports.signOut).toHaveBeenCalledOnce();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
  expect(ports.forgetToken).not.toHaveBeenCalled();
});

test("AC-06.1 a session that ended already is signed out all the same", async () => {
  const { state, ports } = stateWith({ signOutRefusal: refusal("unauthenticated", 401) });
  await state.useOtherAccount();
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
});

test("AC-06.1 without a token the page asks for the link", async () => {
  const { state, ports } = stateWith();
  await state.open(null);
  expect(state.view).toEqual({ kind: "link-missing" });
  expect(ports.currentUser).not.toHaveBeenCalled();
});

test("AC-06.1 a lost connection can be tried again with the same link", async () => {
  const { state, ports } = stateWith();
  ports.confirmEmail.mockRejectedValueOnce(refusal("unreachable", 0));
  await state.open("link-token");
  expect(state.view).toEqual({ kind: "failed", reason: "Refused: unreachable." });
  await state.tryAgain();
  expect(ports.confirmEmail).toHaveBeenLastCalledWith("link-token");
  expect(state.view.kind).toBe("confirmed");
});
