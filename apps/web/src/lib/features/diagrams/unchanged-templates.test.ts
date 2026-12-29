import { describe, expect, test } from "vitest";

import {
  forgetUnchangedTemplateDiagram,
  isUnchangedTemplateDiagram,
  noteUnchangedTemplateDiagram,
  unchangedTemplatesStorageKey,
} from "./unchanged-templates.ts";

const mainPlace = { rememberedName: (name: string) => name };
const playgroundPlace = { rememberedName: (name: string) => `playground.${name}` };

function fakeStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  };
}

const brokenStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("unchanged template diagrams", () => {
  test("TP-01.2 a template's diagram is noted until something in it changes", () => {
    const storage = fakeStorage();
    noteUnchangedTemplateDiagram("shop", mainPlace, storage);
    noteUnchangedTemplateDiagram("blog", mainPlace, storage);
    expect(isUnchangedTemplateDiagram("shop", mainPlace, storage)).toBe(true);

    forgetUnchangedTemplateDiagram("shop", mainPlace, storage);

    expect(isUnchangedTemplateDiagram("shop", mainPlace, storage)).toBe(false);
    expect(isUnchangedTemplateDiagram("blog", mainPlace, storage)).toBe(true);
  });

  test("TP-01.2 nothing is left in the storage after the last one changed", () => {
    const storage = fakeStorage();
    noteUnchangedTemplateDiagram("shop", mainPlace, storage);
    forgetUnchangedTemplateDiagram("orders", mainPlace, storage);
    expect(isUnchangedTemplateDiagram("shop", mainPlace, storage)).toBe(true);

    forgetUnchangedTemplateDiagram("shop", mainPlace, storage);

    expect(storage.getItem(unchangedTemplatesStorageKey)).toBeNull();
  });

  test("PG-01.4 the playground and the server's diagrams each remember their own", () => {
    const storage = fakeStorage();
    noteUnchangedTemplateDiagram("shop", playgroundPlace, storage);
    expect(isUnchangedTemplateDiagram("shop", playgroundPlace, storage)).toBe(true);
    expect(isUnchangedTemplateDiagram("shop", mainPlace, storage)).toBe(false);
  });

  test("TP-01.2 a stored list that cannot be read counts as empty", () => {
    const storage = fakeStorage();
    storage.setItem(unchangedTemplatesStorageKey, "{not json");
    expect(isUnchangedTemplateDiagram("shop", mainPlace, storage)).toBe(false);
  });

  test("storage errors are ignored", () => {
    expect(() => noteUnchangedTemplateDiagram("shop", mainPlace, brokenStorage)).not.toThrow();
    expect(() => forgetUnchangedTemplateDiagram("shop", mainPlace, brokenStorage)).not.toThrow();
    expect(isUnchangedTemplateDiagram("shop", mainPlace, brokenStorage)).toBe(false);
  });
});
