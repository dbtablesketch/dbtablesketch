// Asking for a reset link on fake requests (AC-05.1, AC-05.2, AC-05.6).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { ForgotPasswordState, type ForgotPasswordPorts } from "./forgot-password-state.svelte.ts";

async function loadedState(changedPorts: Partial<ForgotPasswordPorts> = {}) {
  const ports = {
    readPublicInstance: vi.fn(async () => ({ isEmailOn: true })),
    requestLink: vi.fn(async () => {}),
    ...changedPorts,
  };
  const state = new ForgotPasswordState(ports);
  await state.load();
  return { state, ports };
}

function refusing(details: Partial<ConstructorParameters<typeof AuthRequestError>[0]>) {
  return {
    requestLink: async () => {
      throw new AuthRequestError({
        code: "internal",
        message: "Refused.",
        status: 500,
        ...details,
      });
    },
  };
}

test("AC-05.1 with email off the page has no form", async () => {
  const { state } = await loadedState({ readPublicInstance: async () => ({ isEmailOn: false }) });
  expect(state.step).toBe("off");
});

test("AC-05.1 without an answer the form shows, and a refusal then says that email is off", async () => {
  const { state } = await loadedState({
    readPublicInstance: async () => {
      throw new Error("no answer");
    },
    ...refusing({ code: "email_not_configured", status: 409 }),
  });
  expect(state.step).toBe("form");
  await state.submit();
  expect(state.step).toBe("off");
});

test("AC-05.2 the address is sent without spaces around it, and asking again keeps it", async () => {
  const { state, ports } = await loadedState();
  state.email = " ada@example.com ";
  await state.submit();
  expect(ports.requestLink).toHaveBeenCalledExactlyOnceWith("ada@example.com");
  expect(state.step).toBe("sent");
  state.askAgain();
  expect(state.step).toBe("form");
  expect(state.email).toBe(" ada@example.com ");
});

test("AC-05.2 a text that is no address shows its error under the field", async () => {
  const { state } = await loadedState(
    refusing({
      code: "invalid_fields",
      status: 422,
      fields: { email: { code: "email_invalid", message: "Enter an email." } },
    }),
  );
  await state.submit();
  expect(state.step).toBe("form");
  expect(state.emailError).toBe("Enter an email.");
  expect(state.formProblem).toBeNull();
});

test("AC-05.6 too many requests say when to try again", async () => {
  const { state } = await loadedState(
    refusing({ code: "too_many_password_resets", status: 429, retryAfterSeconds: 90 }),
  );
  await state.submit();
  expect(state.formProblem).toEqual(["Refused.", "You can try again in 2 minutes."]);
  expect(state.isSubmitting).toBe(false);
});
