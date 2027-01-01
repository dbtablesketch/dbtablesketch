import { expect, test } from "vitest";

import { supportAddress, supportAddressOf } from "./support-address.ts";

test("PG-10.3 the support button only opens a whole https address", () => {
  expect(supportAddressOf("https://opencollective.com/example")).toBe(
    "https://opencollective.com/example",
  );
  for (const value of [null, "", "not-set", "http://example.com", "javascript:alert(1)"]) {
    expect(supportAddressOf(value), String(value)).toBeNull();
  }
});

test("PG-10.3 the app's own support address is none or a whole https address", () => {
  expect(supportAddressOf(supportAddress)).toBe(supportAddress);
});
