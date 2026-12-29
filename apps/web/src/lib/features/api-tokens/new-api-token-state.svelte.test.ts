import { expect, test, vi } from "vitest";

import { apiTokenMessages } from "#lib/i18n/api-token-messages.ts";
import type { ApiToken, IssuedApiToken, NewApiToken } from "#lib/server-api/api-tokens-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { NewApiTokenState } from "./new-api-token-state.svelte.ts";

const texts = {
  unexpectedAnswer: "Not understood.",
  signInAgainIn: (seconds: number) => `Wait ${seconds} seconds.`,
};

const stored: ApiToken = {
  id: "one",
  name: "Backup",
  teamId: null,
  scope: "read",
  lastCharacters: "ab12",
  createdAt: "2026-12-29T10:00:00Z",
  expiresAt: "2027-03-29T10:00:00Z",
  lastUsedAt: null,
};

function stateAnswering(answer: () => Promise<IssuedApiToken>) {
  const ports = {
    makeToken: vi.fn((newToken: NewApiToken) => (void newToken, answer())),
    onMade: vi.fn(),
    onSignedOut: vi.fn(),
  };
  const state = new NewApiTokenState(ports, texts);
  state.open();
  return { state, ports };
}

function stateRefusing(details: Partial<ConstructorParameters<typeof AuthRequestError>[0]>) {
  return stateAnswering(async () => {
    throw new AuthRequestError({ code: "refused", message: "No.", status: 422, ...details });
  });
}

test("AP-01.8 Read and 90 days come first, and the text is gone once the dialog closes", async () => {
  const { state, ports } = stateAnswering(async () => ({ text: "the-text", stored }));
  state.name = "Backup";
  state.password = "typed";
  await state.make(true);
  expect(ports.makeToken).toHaveBeenCalledWith({
    name: "Backup",
    teamId: null,
    scope: "read",
    lifetimeInDays: 90,
    currentPassword: "typed",
  });
  expect(ports.onMade).toHaveBeenCalledWith(stored);
  expect([state.issuedText, state.password]).toEqual(["the-text", ""]);
  state.close();
  expect([state.isOpen, state.issuedText, state.name]).toEqual([false, null, ""]);
});

test("AP-01.8 an account without a password sends none", async () => {
  const { state, ports } = stateAnswering(async () => ({ text: "the-text", stored }));
  await state.make(false);
  expect(ports.makeToken.mock.calls[0]?.[0]).not.toHaveProperty("currentPassword");
});

test("AP-01.8 the dialog stays open while the server answers", async () => {
  let answerNow: (issued: IssuedApiToken) => void = () => undefined;
  const { state, ports } = stateAnswering(
    () => new Promise<IssuedApiToken>((resolve) => (answerNow = resolve)),
  );
  const isMade = state.make(true);
  state.close();
  await state.make(true);
  expect(state.isOpen).toBe(true);
  expect(ports.makeToken).toHaveBeenCalledOnce();
  answerNow({ text: "the-text", stored });
  await isMade;
  expect(state.issuedText).toBe("the-text");
});

test("AP-01.8 a refused name and a wrong password are said at their fields", async () => {
  const badName = stateRefusing({
    code: "invalid_fields",
    fields: { name: { code: "name_required", message: "Enter a name." } },
  });
  await badName.state.make(true);
  expect(badName.state.fieldErrors).toEqual({ name: "Enter a name." });
  expect(badName.state.problem).toBeNull();

  const wrongPassword = stateRefusing({ code: "wrong_password", message: "Wrong." });
  wrongPassword.state.name = "Backup";
  await wrongPassword.state.make(true);
  expect(wrongPassword.state.fieldErrors).toEqual({ current_password: "Wrong." });
  expect(wrongPassword.state.name).toBe("Backup");
});

test("AP-01.8 what belongs to no field is said above the form", async () => {
  const cases = [
    [{ code: "not_found", status: 404 }, [apiTokenMessages.teamGone]],
    [
      { code: "too_many_sign_ins", status: 429, retryAfterSeconds: 60 },
      ["No.", "Wait 60 seconds."],
    ],
    [{ code: "internal", status: 500 }, ["No."]],
  ] as const;
  for (const [details, problem] of cases) {
    const { state } = stateRefusing(details);
    await state.make(true);
    expect(state.problem, details.code).toEqual(problem);
  }
  const { state } = stateAnswering(async () => {
    throw new Error("broken");
  });
  await state.make(true);
  expect(state.problem).toEqual(["Not understood."]);
});

test("TM-08.9 the server can ask to sign in again, and what was typed comes back", async () => {
  const { state } = stateRefusing({ code: "sign_in_again", status: 403 });
  await state.make(false);
  expect([state.isSignInAgainNeeded, state.problem]).toEqual([true, null]);

  const draft = {
    userId: "bea",
    name: "Backup",
    teamId: "shop",
    scope: "read_write",
    lifetimeInDays: 365,
  } as const;
  state.openWithDraft(draft, null);
  expect(state).toMatchObject({
    isOpen: true,
    name: "Backup",
    teamId: "shop",
    scope: "read_write",
    lifetimeInDays: 365,
    isDraftNoticeShown: true,
    isSignInAgainNeeded: false,
  });
  state.openWithDraft(draft, "That was somebody else.");
  expect([state.isDraftNoticeShown, state.problem]).toEqual([false, ["That was somebody else."]]);
});

test("AP-01.8 a session that ended leads to signing in", async () => {
  const { state, ports } = stateRefusing({ code: "unauthenticated", status: 401 });
  await state.make(true);
  expect(ports.onSignedOut).toHaveBeenCalledOnce();
});
