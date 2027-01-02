// What a switch writes otherwise in the checks and the indexed expressions of a table (DR-08.7): names
// and texts in the quotes of the new dialect, whether a boolean column is true, and the function that
// counts letters. All else is a person's SQL and stays as it is; what the new dialect then does not
// read is left out of an export, which says so (../export/foreign-expressions.ts). The Rust core does
// the same (crates/dbtablesketch-core/src/dialect_conversion/convert_expression.rs).
import type { ColumnType, Dialect } from "@dbtablesketch/core-protocol";

import {
  columnNameAt,
  isMysqlFamily,
  isNameOf,
  isSymbol,
  isWordOf,
  nameInQuotes,
  nameOf,
  readTokens,
  wordSet,
  writeBareName,
  type Token,
} from "../operations/check-expressions";

type NamedColumn = { name: string; type: ColumnType };

const letterCounters = wordSet("char_length character_length len length");

/** How the dialect counts the letters of a text, by the name another one has for it. */
function letterCounterIn(dialect: Dialect, written: string): string | null {
  const name = written.toLowerCase();
  if (!letterCounters.has(name)) {
    return null;
  }
  if (dialect === "sqlserver") {
    return "len";
  }
  if (dialect === "sqlite") {
    return "length";
  }
  return name === "len" ? "char_length" : null;
}

const openingQuotes: Record<Dialect, string> = {
  postgresql: '"',
  mysql: "`",
  mariadb: "`",
  sqlite: '"',
  sqlserver: "[",
};

/** What a backslash and a letter stand for in a text of MySQL (String Literals). */
const mysqlEscapes: Record<string, string> = {
  "0": "\0",
  b: "\b",
  n: "\n",
  r: "\r",
  t: "\t",
  Z: "\x1a",
  // In a pattern of LIKE the backslash is part of the text.
  "%": "\\%",
  _: "\\_",
};

/** The text that a token in quotes stands for. */
function textOf(dialect: Dialect, { written }: Token): string {
  const quote = written[0]!;
  const inner = written.slice(1, written.length > 1 && written.endsWith(quote) ? -1 : undefined);
  return isMysqlFamily(dialect)
    ? inner.replace(/\\([^])|''|""/g, (found: string, letter: string | undefined) => {
        if (letter === undefined) {
          return found[0] === quote ? quote : found;
        }
        return mysqlEscapes[letter] ?? letter;
      })
    : inner.replaceAll(quote.repeat(2), quote);
}

function writeText(dialect: Dialect, text: string): string {
  const escaped = isMysqlFamily(dialect) ? text.replaceAll("\\", "\\\\") : text;
  return `'${escaped.replaceAll("'", "''")}'`;
}

const booleanTypeNames = wordSet("bit bool boolean");

function isBoolean({ type }: NamedColumn): boolean {
  return "name" in type && type.array_dims === 0 && booleanTypeNames.has(type.name.toLowerCase());
}

const conditionWords = wordSet("and not or");
const nationalMark = wordSet("n");
const trueWord = wordSet("true");
const falseWord = wordSet("false");

class ExpressionConversion {
  private readonly tokens: Token[];
  private readonly columnsByPosition = new Map<number, NamedColumn>();

  constructor(
    private readonly expression: string,
    tableName: string,
    columns: readonly NamedColumn[],
    private readonly from: Dialect,
    private readonly to: Dialect,
  ) {
    this.tokens = readTokens(from, expression);
    this.tokens.forEach((token, position) => {
      const column =
        columnNameAt(from, tableName, this.tokens, position) &&
        columns.find(({ name }) => isNameOf(from, token, name));
      if (column) {
        this.columnsByPosition.set(position, column);
      }
    });
  }

  /** Whether a condition starts or ends at the token, which is past an end when there is none. */
  private isConditionEdge(position: number, parenthesis: "(" | ")"): boolean {
    const token = this.tokens[position];
    if (token === undefined || isWordOf(token, conditionWords)) {
      return true;
    }
    if (!isSymbol(token, parenthesis)) {
      return false;
    }
    // The parentheses of a function hold its arguments.
    const beforeOpening = this.tokens[position - 1];
    return (
      parenthesis === ")" ||
      beforeOpening === undefined ||
      beforeOpening.kind === "symbol" ||
      isWordOf(beforeOpening, conditionWords)
    );
  }

  /** A boolean column alone is a condition everywhere but in SQL Server. */
  private isWholeCondition(position: number): boolean {
    const column = this.columnsByPosition.get(position);
    return (
      column !== undefined &&
      isBoolean(column) &&
      this.isConditionEdge(position - 1, "(") &&
      this.isConditionEdge(position + 1, ")")
    );
  }

  /** Whether the number is what a boolean column is compared with: `is_open = 1`. */
  private isComparedWithBoolean(position: number): boolean {
    let start = position - 1;
    while (["=", "<", ">", "!"].some((symbol) => isSymbol(this.tokens[start], symbol))) {
      start -= 1;
    }
    const column = this.columnsByPosition.get(start);
    return (
      start < position - 1 &&
      column !== undefined &&
      isBoolean(column) &&
      this.isConditionEdge(position + 1, ")")
    );
  }

  private convertedWord(token: Token, position: number): string {
    const { to } = this;
    const next = this.tokens[position + 1];
    if (to === "sqlserver" && isWordOf(token, trueWord)) {
      return "1";
    }
    if (to === "sqlserver" && isWordOf(token, falseWord)) {
      return "0";
    }
    // `N'...'`
    if (
      this.from === "sqlserver" &&
      isWordOf(token, nationalMark) &&
      next?.kind === "text" &&
      next.start === token.start + 1
    ) {
      return "";
    }
    return (isSymbol(next, "(") ? letterCounterIn(to, token.written) : null) ?? token.written;
  }

  private convertedText(token: Token, position: number): string {
    const previous = this.tokens[position - 1];
    const hasOwnEscapes =
      this.from === "postgresql" &&
      (token.written.startsWith("$") ||
        (isWordOf(previous, wordSet("e")) && previous!.start + 1 === token.start));
    return hasOwnEscapes ? token.written : writeText(this.to, textOf(this.from, token));
  }

  private converted(token: Token, position: number): string {
    const { from, to } = this;
    const column = this.columnsByPosition.get(position);
    if (column) {
      const name =
        token.kind === "quotedName"
          ? nameInQuotes(to, column.name, openingQuotes[to])
          : writeBareName(to, column.name);
      return to === "sqlserver" && this.isWholeCondition(position) ? `${name} = 1` : name;
    }
    switch (token.kind) {
      case "word":
        return this.convertedWord(token, position);
      case "text":
        return this.convertedText(token, position);
      case "quotedName":
        // SQLite reads a name in double quotes that no column has as a text.
        return from === "sqlite" && token.written.startsWith('"')
          ? writeText(to, nameOf(token))
          : nameInQuotes(to, nameOf(token), openingQuotes[to]);
      case "number":
        return to === "postgresql" &&
          ["0", "1"].includes(token.written) &&
          this.isComparedWithBoolean(position)
          ? token.written === "1"
            ? "TRUE"
            : "FALSE"
          : token.written;
      case "symbol":
        return token.written;
    }
  }

  convert(): string {
    let converted = "";
    let copiedTo = 0;
    this.tokens.forEach((token, position) => {
      converted += this.expression.slice(copiedTo, token.start) + this.converted(token, position);
      copiedTo = token.start + token.written.length;
    });
    return converted + this.expression.slice(copiedTo);
  }
}

/** The expression as the new dialect reads it; the columns have their new types already. */
export function convertExpression(
  expression: string,
  table: { name: string; columns: readonly NamedColumn[] },
  from: Dialect,
  to: Dialect,
): string {
  return new ExpressionConversion(expression, table.name, table.columns, from, to).convert();
}
