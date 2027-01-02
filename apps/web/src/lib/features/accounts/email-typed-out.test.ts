import { expect, test } from "vitest";

import { isEmailTypedOut } from "./email-typed-out.ts";

test("AC-02.1 SV-10.5 the email counts as typed out without its case and the space around it", () => {
  expect(isEmailTypedOut(" BEA@example.com ", "Bea@Example.com")).toBe(true);
  for (const typedText of ["", " ", "bea@example.co", "bea @example.com"]) {
    expect(isEmailTypedOut(typedText, "bea@example.com")).toBe(false);
  }
  // Only ASCII letters, as the server does.
  expect(isEmailTypedOut("Ä@example.com", "ä@example.com")).toBe(false);
  expect(isEmailTypedOut(" ", "")).toBe(false);
});
