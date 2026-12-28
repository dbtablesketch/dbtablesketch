import { expect, test } from "vitest";

import { safeAddress } from "./safe-address.ts";

test("DS-10.3 http, https and mailto are safe, in the form the browser reads", () => {
  expect(safeAddress("https://example.com/a?b=c#d")).toBe("https://example.com/a?b=c#d");
  expect(safeAddress("HTTP://Example.com")).toBe("http://example.com/");
  expect(safeAddress("mailto:person@example.com")).toBe("mailto:person@example.com");
});

test("DS-10.3 a name of look-alike letters is shown as what it is", () => {
  // The first letter is a Cyrillic one.
  expect(safeAddress("https://\u0430pple.example/")).toBe("https://xn--pple-43d.example/");
});

test("DS-10.3 every other address is not", () => {
  for (const address of [
    "javascript:alert(1)",
    " JAVASCRIPT:alert(1)",
    "java\nscript:alert(1)",
    "java\tscript:alert(1)",
    "\u0001javascript:alert(1)",
    "vbscript:x",
    "data:text/html,x",
    "blob:https://example.com/1",
    "file:///etc/passwd",
    "ftp://example.com",
    "//example.com",
    "/d/shop",
    "example.com",
    "https://",
    "",
  ]) {
    expect(safeAddress(address), address).toBeNull();
  }
});
