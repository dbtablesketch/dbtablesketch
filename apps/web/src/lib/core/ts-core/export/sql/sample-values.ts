// How sample values are written where a database reads them otherwise than the one they were made in
// (DR-08.7): arrays as JSON, times with an offset, and bytes. The Rust core does the same
// (crates/dbtablesketch-core/src/export/sql/sample_values.rs).
import type { Column, Dialect } from "@dbtablesketch/core-protocol";

import { findCatalogType } from "../../type-catalog";

/** The bytes as PostgreSQL writes them in a text, `\x00ff`. */
const bytesInText = /^\\x((?:[0-9a-f]{2})*)$/i;

/** The bytes as an expression: `0x00ff` or `X'00ff'`. */
const bytesInExpression = /^\s*(?:0x((?:[0-9a-f]{2})+)|x'((?:[0-9a-f]{2})*)')\s*$/i;

/** The hexadecimal digits of bytes that a text or an expression stands for, or null. */
export function bytesDigits(value: string, isExpression: boolean): string | null {
  const match = (isExpression ? bytesInExpression : bytesInText).exec(value);
  return match ? (match[1] ?? match[2] ?? "") : null;
}

export function holdsBytes(dialect: Dialect, { type }: Column): boolean {
  return (
    "name" in type &&
    type.array_dims === 0 &&
    !/bit/i.test(type.name) &&
    findCatalogType(dialect, type.name)?.family === "binary"
  );
}

const jsonNumber = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

/** Reads PostgreSQL's text of an array, `{1,"two words",{3}}`. */
class ArrayReader {
  private position = 0;

  constructor(private readonly text: string) {}

  read(): unknown[] | null {
    const list = this.readList();
    return this.position === this.text.length ? list : null;
  }

  private readList(): unknown[] | null {
    if (this.text[this.position] !== "{") {
      return null;
    }
    this.position += 1;
    const list: unknown[] = [];
    if (this.text[this.position] === "}") {
      this.position += 1;
      return list;
    }
    for (;;) {
      const entry = this.readEntry();
      if (entry === undefined) {
        return null;
      }
      list.push(entry);
      const separator = this.text[this.position];
      this.position += 1;
      if (separator === "}") {
        return list;
      }
      if (separator !== ",") {
        return null;
      }
    }
  }

  /** One value, or undefined when none can be read. */
  private readEntry(): unknown {
    if (this.text[this.position] === "{") {
      return this.readList() ?? undefined;
    }
    const pattern = /"((?:[^"\\]|\\[^])*)"|([^{},"\\]+)/y;
    pattern.lastIndex = this.position;
    const match = pattern.exec(this.text);
    if (!match) {
      return undefined;
    }
    this.position = pattern.lastIndex;
    if (match[1] !== undefined) {
      return match[1].replaceAll(/\\([^])/g, "$1");
    }
    const word = match[2]!.trim();
    if (word.toLowerCase() === "null") {
      return null;
    }
    return jsonNumber.test(word) ? new WrittenNumber(word) : word;
  }
}

/** A number that keeps its digits. */
class WrittenNumber {
  constructor(readonly digits: string) {}
}

function writeJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(writeJson).join(", ")}]`;
  }
  return value instanceof WrittenNumber ? value.digits : JSON.stringify(value);
}

/** An array as JSON, or the text itself when it is not PostgreSQL's text of one. */
export function arrayAsJson(text: string): string {
  const list = new ArrayReader(text.trim()).read();
  return list === null ? text : writeJson(list);
}

const shortOffset =
  /^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?) ?([+-]\d{2}):?(\d{2})?$/;

/** A time whose offset has hours and minutes after a blank, as SQL Server reads it. */
export function timeWithWholeOffset(text: string): string {
  return text.replace(
    shortOffset,
    (_text, time: string, hours: string, minutes: string | undefined) =>
      `${time} ${hours}:${minutes ?? "00"}`,
  );
}
