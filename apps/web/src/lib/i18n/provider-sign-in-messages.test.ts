import { expect, test } from "vitest";

import { providerSignInMessages, refusalSentence } from "./provider-sign-in-messages.ts";

const { signInRefusals, accountRefusals } = providerSignInMessages;

test("TM-08.4 no_account says word for word what the server says", () => {
  expect(refusalSentence(signInRefusals, "no_account", "Example")).toBe(
    "This sign-in has no account here. If you have one, sign in with your password and connect Example in your account settings.",
  );
});

test("TM-08.3 a code nobody knows shows nothing", () => {
  for (const code of [null, "", "Call this number", "constructor", "toString", "identity_in_use"]) {
    expect(refusalSentence(signInRefusals, code, "Example"), String(code)).toBeNull();
  }
  expect(refusalSentence(accountRefusals, "identity_in_use", null)).toBe(
    "This sign-in at the sign-in provider is connected to another account here.",
  );
});
