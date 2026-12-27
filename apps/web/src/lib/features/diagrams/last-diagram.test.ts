import { describe, expect, test } from "vitest";

import {
  diagramToReopen,
  forgetLastDiagram,
  forgetUnchangedTemplateDiagram,
  lastDiagramId,
  noteUnchangedTemplateDiagram,
  rememberChangedDiagram,
  rememberLastDiagram,
  rememberOpenedDiagram,
  unchangedTemplatesStorageKey,
} from "./last-diagram.ts";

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

describe("last diagram", () => {
  test("PG-08.9 the remembered diagram is reopened while it is still saved", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", mainPlace, storage);
    expect(diagramToReopen(["blog", "orders"], mainPlace, storage)).toBe("orders");
    expect(lastDiagramId(mainPlace, storage)).toBe("orders");
  });

  test("PG-08.9 a diagram that no longer exists is forgotten", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", mainPlace, storage);
    expect(diagramToReopen(["blog"], mainPlace, storage)).toBeNull();
    expect(lastDiagramId(mainPlace, storage)).toBeNull();
  });

  test("PG-08.9 nothing is remembered on a first visit", () => {
    expect(diagramToReopen(["blog"], mainPlace, fakeStorage())).toBeNull();
  });

  test("PG-01.4 the playground and the server's diagrams each remember their own", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", mainPlace, storage);
    rememberLastDiagram("blog", playgroundPlace, storage);

    expect(diagramToReopen(["orders", "blog"], mainPlace, storage)).toBe("orders");
    expect(diagramToReopen(["orders"], playgroundPlace, storage)).toBeNull();
    expect(lastDiagramId(mainPlace, storage)).toBe("orders");
  });

  test("TP-01.3 an unchanged template's diagram leaves the one open before it as the last", () => {
    const storage = fakeStorage();
    rememberOpenedDiagram("orders", mainPlace, storage);
    noteUnchangedTemplateDiagram("shop", mainPlace, storage);

    rememberOpenedDiagram("shop", mainPlace, storage);

    expect(lastDiagramId(mainPlace, storage)).toBe("orders");
  });

  test("TP-01.3 the first change makes a template's diagram the last, and so does opening it later", () => {
    const storage = fakeStorage();
    noteUnchangedTemplateDiagram("shop", mainPlace, storage);
    noteUnchangedTemplateDiagram("blog", mainPlace, storage);
    rememberOpenedDiagram("shop", mainPlace, storage);

    rememberChangedDiagram("shop", mainPlace, storage);
    expect(lastDiagramId(mainPlace, storage)).toBe("shop");

    rememberOpenedDiagram("blog", mainPlace, storage);
    expect(lastDiagramId(mainPlace, storage)).toBe("shop");
    forgetLastDiagram(mainPlace, storage);
    rememberOpenedDiagram("shop", mainPlace, storage);
    expect(lastDiagramId(mainPlace, storage)).toBe("shop");
  });

  test("TP-01.3 a change in any other diagram remembers nothing new", () => {
    const storage = fakeStorage();
    rememberOpenedDiagram("orders", mainPlace, storage);
    rememberChangedDiagram("blog", mainPlace, storage);
    expect(lastDiagramId(mainPlace, storage)).toBe("orders");
  });

  test("TP-01.3 a template's diagram renamed or deleted on the list is no longer unchanged", () => {
    const storage = fakeStorage();
    noteUnchangedTemplateDiagram("shop", mainPlace, storage);

    expect(forgetUnchangedTemplateDiagram("shop", mainPlace, storage)).toBe(true);

    expect(storage.getItem(unchangedTemplatesStorageKey)).toBeNull();
    rememberOpenedDiagram("shop", mainPlace, storage);
    expect(lastDiagramId(mainPlace, storage)).toBe("shop");
  });

  test("TP-01.3 a stored list that cannot be read counts as empty", () => {
    const storage = fakeStorage();
    storage.setItem(unchangedTemplatesStorageKey, "{not json");
    rememberOpenedDiagram("shop", mainPlace, storage);
    expect(lastDiagramId(mainPlace, storage)).toBe("shop");
  });

  test("storage errors are ignored", () => {
    expect(() => noteUnchangedTemplateDiagram("shop", mainPlace, brokenStorage)).not.toThrow();
    expect(() => rememberOpenedDiagram("shop", mainPlace, brokenStorage)).not.toThrow();
    expect(() => rememberChangedDiagram("shop", mainPlace, brokenStorage)).not.toThrow();
    expect(() => rememberLastDiagram("orders", mainPlace, brokenStorage)).not.toThrow();
    expect(() => forgetLastDiagram(mainPlace, brokenStorage)).not.toThrow();
    expect(lastDiagramId(mainPlace, brokenStorage)).toBeNull();
    expect(diagramToReopen(["orders"], mainPlace, brokenStorage)).toBeNull();
  });
});
