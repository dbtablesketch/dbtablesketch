// What people are told of characters the PDF's fonts lack (DC-05.3, EX-15.3).
import { expect, test } from "vitest";

import { missingCharactersText } from "./missing-characters.ts";

test("DC-05.3 EX-15.3 missing characters are counted, and the first 24 are named", () => {
  expect(missingCharactersText([])).toBeNull();
  expect(missingCharactersText(["漢"])).toBe(
    "1 character is not in this file's fonts and shown as a box: U+6F22. Copied text still has them.",
  );
  const many = Array.from({ length: 30 }, (_, position) => String.fromCodePoint(0x4e00 + position));
  const text = missingCharactersText(many)!;
  expect(text).toContain("30 characters are not in this file's fonts");
  expect(text).toContain("U+4E17 and 6 more.");
  expect(text).not.toContain("U+4E18");
});
