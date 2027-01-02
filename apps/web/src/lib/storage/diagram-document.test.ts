// The lock leaves a document that becomes a new diagram, and nothing else of it changes (DM-12.3).
import { expect, test } from "vitest";

import blogText from "../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";

import { unlockDocument } from "./diagram-document.ts";

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
const textOf = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);

test("DM-12.3 a locked document is unlocked, everything else byte for byte the same", () => {
  const lockedText = blogText.replace('"locked": false', '"locked": true');
  expect(JSON.parse(lockedText).settings.locked).toBe(true);
  expect(textOf(unlockDocument(bytesOf(lockedText)))).toBe(blogText);
});

test("DM-12.3 a document that is not locked, or from before the lock, comes back as it is", () => {
  const olderText = '{ "format_version": 8, "settings": { "autosave_seconds": 20 } }';
  for (const text of [blogText, olderText, '{ "name": "No settings" }']) {
    expect(textOf(unlockDocument(bytesOf(text)))).toBe(text);
  }
});
