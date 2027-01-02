// Pasting text on the canvas (SE-03.3): our own copy is known by its text, whatever the system's
// clipboard did to its line ends.
import type { Operation } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { RememberedValues } from "#lib/storage/remembered-values.ts";

import { ClipboardActions } from "./clipboard-actions.svelte.ts";

const copiedDbml = 'Table "users" {\n  "id" bigint [pk]\n}\n';
const copiedJson = JSON.stringify({
  schema: { tables: [{}], notes: [] },
  layout: { tables: { users: { x: 10, y: 20 } } },
});

function rememberedInMemory(): RememberedValues {
  const values = new Map<string, string>();
  return {
    getItem: (name) => values.get(name) ?? null,
    setItem: (name, value) => void values.set(name, value),
    removeItem: (name) => void values.delete(name),
  };
}

/** The clipboard actions of a diagram whose core copies one table, and what they applied. */
function clipboardWithOneTable() {
  const applied: Operation[] = [];
  const session = {
    copyToClipboard: async () => ({ json: copiedJson, dbml: copiedDbml }),
    apply: async (_label: string, operations: Operation[]) => void applied.push(...operations),
  };
  const clipboard = new ClipboardActions({
    session,
    index: { entries: new Map(), tables: [] },
    selection: { selectMany: () => {} },
    isEditable: () => true,
    rememberedValues: rememberedInMemory(),
  } as unknown as ConstructorParameters<typeof ClipboardActions>[0]);
  return { clipboard, applied };
}

describe("a paste of text", () => {
  beforeEach(() => vi.stubGlobal("navigator", { clipboard: { writeText: async () => {} } }));
  afterEach(() => vi.unstubAllGlobals());

  test.each([
    ["as it was copied", copiedDbml],
    ["with the line ends of Windows", copiedDbml.replaceAll("\n", "\r\n")],
  ])("SE-03.3 our own copy pastes its tables, %s", async (_lineEnds, pastedText) => {
    const { clipboard, applied } = clipboardWithOneTable();
    await clipboard.copy(["users"]);
    await clipboard.pasteText(pastedText);
    expect(applied).toMatchObject([{ op: "objects.paste", json: copiedJson }]);
  });

  test("SE-03.3 other text pastes nothing", async () => {
    const { clipboard, applied } = clipboardWithOneTable();
    await clipboard.copy(["users"]);
    await clipboard.pasteText("not a diagram");
    expect(applied).toEqual([]);
  });
});
