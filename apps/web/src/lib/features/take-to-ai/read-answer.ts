// What a chat's answer holds (AI-10.4, AI-10.5): the changes in its code blocks as one list, in their
// order, whatever words stand around them; a schema in SQL or DBML instead; or neither. Whether the
// changes run is the core's to say.
import type { Operation } from "@dbtablesketch/core-protocol";

import {
  deepestNesting,
  largestTextBytes,
  readLinkChanges,
} from "#lib/features/diagram-links/link-changes.ts";
import { patchTextOf } from "#lib/features/import-export/patch-input.ts";
import { answerMessages as labels } from "#lib/i18n/take-to-ai-messages.ts";

import { endOfString, lookAtJson } from "./json-fault.ts";

export type SchemaLanguage = "sql" | "dbml";

export type ReadAnswer =
  | { kind: "changes"; operations: Operation[] }
  | { kind: "nothing" }
  /** A schema that Import reads. */
  | { kind: "schema"; language: SchemaLanguage; text: string }
  | { kind: "refused"; reason: string };

/** A piece of the answer and where it starts in it. */
type Piece = { start: number; text: string };

/** A line that opens or closes a code block, also one that is indented, as in a list. */
const fenceLine = /^[ \t]*(`{3,}|~{3,})([^\n]*)$/gm;
const objectStart = /^[ \t]*\{/gm;

const languages: Record<SchemaLanguage, { table: RegExp; statement: RegExp }> = {
  sql: {
    table: /^[ \t]*create\s+(?:\w+\s+){0,3}table\b/im,
    statement: /^[ \t]*(?:create|alter|comment)\s/im,
  },
  dbml: {
    table: /^[ \t]*table[ \t]+[^\n{]*\{/im,
    statement: /^[ \t]*(?:table|tablegroup|enum|ref|project)\b[^\n{:]*[{:]/im,
  },
};

export const tooLargeAnswer = { kind: "refused", reason: labels.tooLarge } as const;

export function isTooLarge(text: string): boolean {
  // A character has at most 3 bytes, so most texts need no counting.
  return (
    text.length > largestTextBytes ||
    (text.length * 3 > largestTextBytes &&
      new TextEncoder().encode(text).byteLength > largestTextBytes)
  );
}

export function readAnswer(text: string): ReadAnswer {
  if (isTooLarge(text)) {
    return tooLargeAnswer;
  }
  const blocks = codeBlocks(text);
  const patches = [blocks, looseObjects(text)]
    .map((pieces) => pieces.filter(isPatch))
    .find((found) => found.length > 0);
  if (patches === undefined) {
    return blocks.length > 0 ? schemaInBlocks(blocks) : schemaInWords(text);
  }
  const operations: Operation[] = [];
  for (const patch of patches) {
    const { deepestLevel, faultIndex } = lookAtJson(patch.text);
    if (deepestLevel > deepestNesting) {
      return { kind: "refused", reason: labels.tooDeep };
    }
    const faultLine = faultIndex === null ? null : lineAt(text, patch.start + faultIndex);
    const changes = readLinkChanges(
      patch.text,
      { ...labels.patch, notJson: () => labels.notJson(faultLine) },
      operations.length,
    );
    if (!changes.ok) {
      return { kind: "refused", reason: changes.message };
    }
    // One by one: a patch may have more operations than a call takes arguments.
    for (const operation of changes.operations) {
      operations.push(operation);
    }
  }
  return { kind: "changes", operations };
}

/** The insides of the code blocks. One that is never closed, as in a cut answer, goes to the end. */
function codeBlocks(text: string): Piece[] {
  const blocks: Piece[] = [];
  let opening: { fence: string; start: number } | null = null;
  for (const line of text.matchAll(fenceLine)) {
    const [wholeLine, fence = "", rest = ""] = line;
    if (opening === null) {
      const isCodeInALine = fence.startsWith("`") && rest.includes("`");
      if (!isCodeInALine) {
        opening = { fence, start: Math.min(line.index + wholeLine.length + 1, text.length) };
      }
    } else if (fence.startsWith(opening.fence) && rest.trim() === "") {
      blocks.push({ start: opening.start, text: text.slice(opening.start, line.index) });
      opening = null;
    }
  }
  if (opening !== null) {
    blocks.push({ start: opening.start, text: text.slice(opening.start) });
  }
  return blocks;
}

/** The objects that start a line, for an answer that was copied without the fences of its blocks. */
function looseObjects(text: string): Piece[] {
  const objects: Piece[] = [];
  objectStart.lastIndex = 0;
  for (let match = objectStart.exec(text); match !== null; match = objectStart.exec(text)) {
    const start = match.index + match[0].length - 1;
    const end = endOfObject(text, start);
    objects.push({ start, text: text.slice(start, end) });
    objectStart.lastIndex = end;
  }
  return objects;
}

/** After the brace that closes the one at `start`, or the text's end. */
function endOfObject(text: string, start: number): number {
  let level = 0;
  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      // A string that a line ends is a fault, which is found when the object is read.
      index = (endOfString(text, index) ?? index + 1) - 1;
    } else if (character === "{") {
      level += 1;
    } else if (character === "}") {
      level -= 1;
      if (level === 0) {
        return index + 1;
      }
    }
  }
  return text.length;
}

function isPatch({ text }: Piece): boolean {
  return patchTextOf(new TextEncoder().encode(text).buffer as ArrayBuffer) !== null;
}

function lineAt(text: string, index: number): number {
  let line = 1;
  for (let at = text.indexOf("\n"); at !== -1 && at < index; at = text.indexOf("\n", at + 1)) {
    line += 1;
  }
  return line;
}

/** The language of the first table in the text, or null when it has none. */
function schemaLanguageOf(text: string): SchemaLanguage | null {
  const found = (["sql", "dbml"] as const)
    .map((language) => ({ language, start: text.search(languages[language].table) }))
    .filter(({ start }) => start !== -1)
    .sort((one, other) => one.start - other.start);
  return found[0]?.language ?? null;
}

/** All blocks of the language that the first one with a table is in. */
function schemaInBlocks(blocks: readonly Piece[]): ReadAnswer {
  const language = blocks
    .map((block) => schemaLanguageOf(block.text))
    .find((candidate) => candidate !== null);
  if (language === undefined || language === null) {
    return { kind: "nothing" };
  }
  const parts = blocks.filter((block) => languages[language].statement.test(block.text));
  return { kind: "schema", language, text: parts.map((part) => part.text).join("\n") };
}

/** A schema without a code block, from its first statement on. */
function schemaInWords(text: string): ReadAnswer {
  const language = schemaLanguageOf(text);
  if (language === null) {
    return { kind: "nothing" };
  }
  return { kind: "schema", language, text: text.slice(text.search(languages[language].statement)) };
}
