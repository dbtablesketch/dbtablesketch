import { describe, expect, test } from "vitest";

import { patchTextOf } from "./patch-input.ts";

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

describe("changes among the inputs of an import", () => {
  test("AL-01.4 a JSON object with ops is changes, also one that is cut off", () => {
    for (const text of ['{"version":1,"ops":[]}', '\n\t { "ops": [', '{"ops":[]}\n']) {
      expect(patchTextOf(bytesOf(text)), text).toBe(text);
      expect(patchTextOf(bytesOf(text), "dbtablesketch"), text).toBe(text);
    }
    expect(patchTextOf(bytesOf('\ufeff{"ops":[]}'))).toBe('{"ops":[]}');
  });

  test("AL-01.4 a diagram file, any other text and a chosen format are left to the core", () => {
    for (const text of [
      "",
      "  \n",
      'CREATE TABLE "ops" (id int);',
      '{"format": "dbtablesketch", "name": "ops", "ops": []}',
      '{"tables": []}',
      '[{"ops":[]}]',
    ]) {
      expect(patchTextOf(bytesOf(text)), text).toBeNull();
    }
    expect(patchTextOf(bytesOf('{"ops":[]}'), "sql")).toBeNull();
  });
});
