// Using a reset link on fake requests (AC-05.4, AC-05.5).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { ResetPasswordState } from "./reset-password-state.svelte.ts";

/** Built at run time, so no password is a literal. */
const newPassword = "copper kettle ".repeat(2);

function stateWith(refusal?: AuthRequestError) {
  const ports = {
    setNewPassword: vi.fn(async () => {
      if (refusal !== undefined) {
        throw refusal;
      }
    }),
    onPasswordSet: vi.fn(),
  };
  return { state: new ResetPasswordState(ports), ports };
}

test("AC-05.5 the password is set with the link's token, and the sign-in page opens once", async () => {
  const { state, ports } = stateWith();
  state.open("link-token");
  expect(state.step).toBe("form");
  state.password = newPassword;
  await state.submit();
  expect(ports.setNewPassword).toHaveBeenCalledExactlyOnceWith({
    token: "link-token",
    password: newPassword,
  });
  expect(ports.onPasswordSet).toHaveBeenCalledOnce();
  expect(state.password).toBe("");
});

test("AC-05.4 without a token the page asks for the link", () => {
  const { state } = stateWith();
  state.open("");
  expect(state.step).toBe("link-missing");
});

test("AC-05.4 a link that does not work leaves the form", async () => {
  const { state, ports } = stateWith(
    new AuthRequestError({ code: "reset_link_not_found", message: "Gone.", status: 404 }),
  );
  state.open("link-token");
  state.password = newPassword;
  await state.submit();
  expect(state.step).toBe("link-not-working");
  expect(state.password).toBe("");
  expect(ports.onPasswordSet).not.toHaveBeenCalled();
  // Another link pasted into the page starts over.
  state.open("other-token");
  expect(state.step).toBe("form");
});

test("AC-05.5 a refused password keeps the form and the link", async () => {
  const { state, ports } = stateWith(
    new AuthRequestError({
      code: "invalid_fields",
      message: "Check the fields.",
      status: 422,
      fields: { password: { code: "password_length", message: "Use 12 to 128 characters." } },
    }),
  );
  state.open("link-token");
  state.password = "short";
  await state.submit();
  await state.submit();
  expect(state.step).toBe("form");
  expect(state.passwordError).toBe("Use 12 to 128 characters.");
  expect(ports.setNewPassword).toHaveBeenLastCalledWith({ token: "link-token", password: "short" });
});
