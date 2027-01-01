import { expect, test } from "bun:test";

import { supportAddressOf } from "./community-links";

test("an https address is where the project is supported", () => {
  expect(supportAddressOf("https://example.com/dbtablesketch")).toBe(
    "https://example.com/dbtablesketch",
  );
});

test("anything else is no address, so no link leads nowhere", () => {
  const otherValues = [
    undefined,
    "",
    "https://",
    "not-set",
    "example.com/dbtablesketch",
    "/support",
    "http://example.com/dbtablesketch",
    "javascript:alert(1)",
    "mailto:someone@example.com",
  ];
  for (const value of otherValues) {
    expect(supportAddressOf(value), String(value)).toBeNull();
  }
});
