import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, test } from "vitest";

import type { Dialect } from "../generated/Dialect";

import { exampleKeyOfSeveralColumns, exampleText } from "./examples";
import {
  dialectNames,
  driverOfDialect,
  encodeLinkText,
  linkStart,
  plainCharacters,
  writeLink,
  type PromptLinkKind,
} from "./link-rules";
import { explainedColumnFields, explainedOperations, writePrompt } from "./prompt-texts";

type Definition = {
  properties?: Record<string, { $ref?: string }>;
  required?: string[];
};
const definitions = (
  JSON.parse(
    readFileSync(join(import.meta.dirname, "..", "..", "schema-patch-contract.json"), "utf8"),
  ) as { $defs: Record<string, Definition> }
).$defs;

const appAddress = "https://example.com/app/";
const dialects = Object.keys(driverOfDialect) as Dialect[];
const prompts = dialects.flatMap((dialect) =>
  (["ddl", "patch"] as PromptLinkKind[]).map((kind) => ({
    kind,
    dialect,
    prompt: writePrompt(kind, dialect, appAddress),
  })),
);

describe.each(prompts)("the $kind prompt for $dialect", ({ kind, dialect, prompt }) => {
  const lines = prompt.split("\n");

  test("AL-01.2 has the app's address with the database, and no other address", () => {
    expect(lines).toContain(linkStart(kind, dialect, appAddress));
    const addresses = prompt.match(/\w+:\/\/\S+/g) ?? [];
    expect(addresses.length).toBeGreaterThan(0);
    for (const address of addresses) {
      expect(address.startsWith(`${appAddress}?driver=${driverOfDialect[dialect]}`), address).toBe(
        true,
      );
    }
  });

  test("AL-01.2 names no AI product, and nothing the app does not have", () => {
    expect(prompt).not.toMatch(
      /\b(chatgpt|openai|gpt|claude|anthropic|gemini|copilot|cursor|mistral|llama|deepseek|grok|perplexity|mcp|api)\b/i,
    );
    expect(prompt).not.toMatch(/undefined|\[object|\u2014/);
  });

  test("AL-01.3 names every character that stays and has the example with its link", () => {
    for (const { inWords } of plainCharacters) {
      expect(prompt).toContain(inWords);
    }
    const example = exampleText(kind, dialect);
    expect(prompt).toContain(`\n${example}\n`);
    expect(lines).toContain(writeLink(kind, dialect, appAddress, example));
  });

  test("AL-01.3 the codes it lists are the encoder's", () => {
    const codes = [...prompt.matchAll(/(?<= {2})(\S) (%[0-9A-F]{2})(?= {2}|\n)/g)];
    expect(codes.length).toBeGreaterThan(20);
    for (const [, character = "", code] of codes) {
      expect(encodeLinkText(character)).toBe(code);
    }
  });

  test("AL-01.4 asks for a short link, and else for a code block to paste into Import", () => {
    expect(prompt).toContain("at most 8,000 characters");
    expect(prompt).toContain(`the whole ${kind === "ddl" ? "SQL" : "JSON"} in one code block`);
    expect(prompt).toContain("choose Import and paste it there");
  });

  test("AL-01.1 is for the chosen database, and ends where the person writes", () => {
    expect(lines[0]).toContain(`a ${dialectNames[dialect]} database`);
    expect(prompt.endsWith("\nWHAT I NEED\n")).toBe(true);
  });
});

describe.each(dialects)("what the patch prompt for %s explains", (dialect) => {
  /** Every name is in the contract, and every one the contract demands is explained. */
  function expectExplained(definition: Definition | undefined, names: string[], place: string) {
    expect(Object.keys(definition?.properties ?? {}), place).toEqual(expect.arrayContaining(names));
    expect(names, place).toEqual(expect.arrayContaining(definition?.required ?? []));
  }

  test("AL-01.4 the operations and their fields come from the contract", () => {
    for (const operation of explainedOperations(dialect)) {
      const { name, objectField, definition, fields, otherFields = {} } = operation;
      const beside = ["op", objectField, ...Object.keys(otherFields)];
      expectExplained(definitions[name], beside, name);
      expect(definitions[name]?.properties?.[objectField]?.$ref).toBe(`#/$defs/${definition}`);
      expectExplained(definitions[definition], Object.keys(fields), definition);
    }
  });

  test("AL-01.4 the fields of a column come from the contract", () => {
    expectExplained(
      definitions.NewColumn,
      Object.keys(explainedColumnFields(dialect)),
      "NewColumn",
    );
  });

  test("AL-01.4 the prompt says how a primary key of several columns is written", () => {
    const prompt = writePrompt("patch", dialect, appAddress);
    expect(prompt).toContain(JSON.stringify([exampleKeyOfSeveralColumns]));
    expect(prompt).toContain(
      'for a key of several columns leave it out and give the table "indexes"',
    );
  });

  test("AL-01.4 the prompt has every one of them", () => {
    const prompt = writePrompt("patch", dialect, appAddress);
    for (const { name, fields } of explainedOperations(dialect)) {
      expect(prompt).toContain(`{"op":"${name}",`);
      for (const field of Object.keys({ ...fields, ...explainedColumnFields(dialect) })) {
        expect(prompt).toContain(`- "${field}": `);
      }
    }
  });
});
