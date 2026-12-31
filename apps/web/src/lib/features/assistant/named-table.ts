// The tables that an answer names (AI-06.6): which table a name stands for, and where a sentence of the
// core names one.
import type { IndexEntry } from "@dbtablesketch/core-protocol";

import { shownNameOf } from "#lib/features/canvas-ui/name-with-schema.ts";

export type NamedTable = Pick<IndexEntry, "id" | "name" | "schema_name">;

/** A group that an answer offers to arrange (AI-06.7). */
export type NamedGroup = Pick<IndexEntry, "id" | "name">;

/** A part of a sentence; `tableId` is null for the words between the tables. */
export type SentencePiece = { text: string; tableId: string | null };

/** The most characters of a name that is looked for in a sentence. */
const longestNameInSentence = 200;
/** What a name goes on with: `order` is not named by `orders`, `order-items` or `order.total`. */
const moreOfName = /^(?:[\p{L}\p{N}_-]|\.[\p{L}\p{N}_])/u;

export class TableNames {
  /** By the name as the diagram shows it, with its schema. Null when several tables have it. */
  readonly #idsByShownName = new Map<string, string | null>();
  /** By the name alone. */
  readonly #idsByName = new Map<string, string | null>();
  readonly #shownNamesById = new Map<string, string>();

  constructor(tables: readonly NamedTable[]) {
    for (const table of tables) {
      const shownName = shownNameOf(table);
      addName(this.#idsByShownName, shownName, table.id);
      addName(this.#idsByName, table.name, table.id);
      this.#shownNamesById.set(table.id, shownName);
    }
  }

  /**
   * The table that has this name, and null when none or more than one has it. The name as the diagram
   * shows it goes first: `users` is the table without a schema also when there is an `auth.users`.
   */
  find(name: string): string | null {
    return this.#idsByShownName.get(name) ?? this.#idsByName.get(name) ?? null;
  }

  /** The name of a table as the diagram shows it, null when the diagram does not have it any more. */
  nameOf(tableId: string): string | null {
    return this.#shownNamesById.get(tableId) ?? null;
  }

  /**
   * A sentence of the core in pieces, such as "Table orders already has a primary key". It writes a
   * table's name or id after the word "table", without marks. An id is replaced by the table's name.
   */
  piecesOf(sentence: string): SentencePiece[] {
    const pieces: SentencePiece[] = [];
    let end = 0;
    for (const { index, 0: word } of sentence.matchAll(/\btable /gi)) {
      const start = index + word.length;
      const found = index < end ? null : this.#findAt(sentence, start);
      if (found !== null) {
        pieces.push({ text: sentence.slice(end, start), tableId: null }, found.piece);
        end = found.end;
      }
    }
    if (end < sentence.length) {
      pieces.push({ text: sentence.slice(end), tableId: null });
    }
    return pieces;
  }

  /** The longest name or id that begins here and ends with a word. */
  #findAt(sentence: string, start: number): { piece: SentencePiece; end: number } | null {
    for (
      let end = Math.min(sentence.length, start + longestNameInSentence);
      end > start;
      end -= 1
    ) {
      if (moreOfName.test(sentence.slice(end))) {
        continue;
      }
      const text = sentence.slice(start, end);
      const shownName = this.#shownNamesById.get(text);
      const tableId = shownName === undefined ? this.find(text) : text;
      if (tableId !== null) {
        return { piece: { text: shownName ?? text, tableId }, end };
      }
    }
    return null;
  }
}

function addName(ids: Map<string, string | null>, name: string, tableId: string): void {
  ids.set(name, ids.has(name) ? null : tableId);
}
