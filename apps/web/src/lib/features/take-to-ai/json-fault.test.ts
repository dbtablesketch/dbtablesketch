import { describe, expect, test } from "vitest";

import { lookAtJson } from "./json-fault.ts";

/** What stands where the text stops being JSON; empty at its end. */
const faultIn = (text: string): string | null => {
  const { faultIndex } = lookAtJson(text);
  return faultIndex === null ? null : text.slice(faultIndex);
};

describe("where a text stops being JSON", () => {
  test("AI-10.5 JSON has no fault", () => {
    for (const text of [
      "{}",
      " [ ] \r\n",
      '{"a":[1,-2.5e+3,true,false,null,"\\"]}\\\\"],"b":{"c":{}}}',
      '"text"',
      "0",
    ]) {
      expect(() => JSON.parse(text) as unknown, text).not.toThrow();
      expect(faultIn(text), text).toBeNull();
    }
  });

  test("AI-10.5 the first thing that JSON does not have there is the fault", () => {
    for (const [text, fault] of [
      ['{"a":1,}', "}"],
      ["[1,]", "]"],
      ['{"a":{"b":1]}', "]}"],
      ['{"a" 1}', "1}"],
      ["{a:1}", "a:1}"],
      ["[1 2]", "2]"],
      ['{"a":1} and more', "and more"],
      ['{"a":"no end\n}', '"no end\n}'],
      ['{"a":[1,', ""],
      ["// words\n{}", "// words\n{}"],
      ["", ""],
    ] as const) {
      expect(() => JSON.parse(text) as unknown, text).toThrow();
      expect(faultIn(text), text).toBe(fault);
    }
  });

  test("AI-10.5 the depth is counted without an end to how deep it goes", () => {
    expect(lookAtJson('{"a":[{"b":"[[["}],"c":[]}').deepestLevel).toBe(3);
    const levels = 100_000;
    expect(lookAtJson("[".repeat(levels) + "]".repeat(levels))).toEqual({
      deepestLevel: levels,
      faultIndex: null,
    });
    expect(lookAtJson("[".repeat(levels)).deepestLevel).toBe(levels);
  });
});
