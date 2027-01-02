import { describe, expect, test } from "vitest";

import {
  forgetUntouchedDiagram,
  keepUntouchedDiagram,
  readUntouchedDiagram,
  untouchedCharacterLimit,
  untouchedDiagramsStorageKey,
  type UntouchedDocument,
} from "./untouched-diagrams.ts";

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

function refuse(): never {
  throw new Error("blocked");
}
const brokenStorage = { getItem: refuse, setItem: refuse, removeItem: refuse };

function documentOf(text: string, { isLinkDraft = false } = {}): UntouchedDocument {
  return { bytes: new TextEncoder().encode(text).buffer as ArrayBuffer, isLinkDraft };
}

function textOf(untouched: UntouchedDocument | null): string | null {
  return untouched && new TextDecoder().decode(untouched.bytes);
}

describe("untouched diagrams", () => {
  test("PG-08.12 each diagram that was left comes back as it was, until it is forgotten", () => {
    const storage = fakeStorage();
    keepUntouchedDiagram("shop", documentOf("Größe"), mainPlace, storage);
    keepUntouchedDiagram("blog", documentOf("blog", { isLinkDraft: true }), mainPlace, storage);
    expect(textOf(readUntouchedDiagram("shop", mainPlace, storage))).toBe("Größe");
    expect(readUntouchedDiagram("shop", mainPlace, storage)?.isLinkDraft).toBe(false);
    expect(readUntouchedDiagram("blog", mainPlace, storage)?.isLinkDraft).toBe(true);
    expect(readUntouchedDiagram("orders", mainPlace, storage)).toBeNull();

    forgetUntouchedDiagram("shop", mainPlace, storage);
    expect(readUntouchedDiagram("shop", mainPlace, storage)).toBeNull();
    forgetUntouchedDiagram("blog", mainPlace, storage);
    expect(storage.getItem(untouchedDiagramsStorageKey)).toBeNull();
  });

  test("PG-08.12 the ones left first go when they have too much text, and one too large is not kept", () => {
    const storage = fakeStorage();
    const halfOfLimit = "a".repeat(untouchedCharacterLimit / 2);
    for (const diagramId of ["first", "second", "third"]) {
      keepUntouchedDiagram(diagramId, documentOf(halfOfLimit), mainPlace, storage);
    }
    expect(readUntouchedDiagram("first", mainPlace, storage)).toBeNull();
    expect(readUntouchedDiagram("second", mainPlace, storage)).not.toBeNull();
    expect(readUntouchedDiagram("third", mainPlace, storage)).not.toBeNull();

    const tooLarge = documentOf("a".repeat(untouchedCharacterLimit + 1));
    keepUntouchedDiagram("large", tooLarge, mainPlace, storage);
    expect(readUntouchedDiagram("large", mainPlace, storage)).toBeNull();
  });

  test("PG-08.12 the playground and the server's diagrams each remember their own", () => {
    const storage = fakeStorage();
    keepUntouchedDiagram("shop", documentOf("shop"), playgroundPlace, storage);
    expect(readUntouchedDiagram("shop", playgroundPlace, storage)).not.toBeNull();
    expect(readUntouchedDiagram("shop", mainPlace, storage)).toBeNull();
  });

  test("storage that is blocked or cannot be read counts as empty", () => {
    const storage = fakeStorage();
    for (const storedText of ["{not json", "{}", '[null, { "diagramId": "shop" }]']) {
      storage.setItem(untouchedDiagramsStorageKey, storedText);
      expect(readUntouchedDiagram("shop", mainPlace, storage)).toBeNull();
    }
    const shop = documentOf("shop");
    expect(() => keepUntouchedDiagram("shop", shop, mainPlace, brokenStorage)).not.toThrow();
    expect(() => forgetUntouchedDiagram("shop", mainPlace, brokenStorage)).not.toThrow();
    expect(readUntouchedDiagram("shop", mainPlace, brokenStorage)).toBeNull();
  });
});
