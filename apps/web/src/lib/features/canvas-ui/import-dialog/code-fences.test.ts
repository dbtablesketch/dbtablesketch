import { describe, expect, test } from "vitest";

import { withoutCodeFences } from "./code-fences.ts";

describe("code fences around a pasted text", () => {
  test("AL-01.4 one pair is taken off, and every line keeps its number", () => {
    expect(withoutCodeFences("```sql\nSELECT 1;\nSELECT 2;\n```")).toBe("\nSELECT 1;\nSELECT 2;\n");
    expect(withoutCodeFences("```\n{}\n```\n\n")).toBe("\n{}\n");
    expect(withoutCodeFences("\n  ```json\r\n{}\r\n```\r\n")).toBe("\n  \n{}\r\n");
  });

  test("AL-01.4 a text without the pair stays as it is", () => {
    for (const text of ["", "SELECT 1;", "```", "``````", "```sql\nSELECT 1;", "SELECT 1;\n```"]) {
      expect(withoutCodeFences(text), text).toBe(text);
    }
  });
});
