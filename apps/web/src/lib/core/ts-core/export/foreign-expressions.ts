// What in an expression only other databases read (DR-08.7): a switch rewrites what it knows
// (../dialect-conversion/), and a check or a default with one of these would stop the script. Only what
// no version of the database has is listed, so a person's own functions always pass. The Rust core does
// the same (crates/dbtablesketch-core/src/export/foreign_expressions.rs).
import type { Column, Dialect, Enum, Table } from "@dbtablesketch/core-protocol";

import {
  columnNameAt,
  isNameOf,
  isSymbol,
  readTokens,
  type Token,
} from "../operations/check-expressions";

const mysqlFamily: readonly Dialect[] = ["mysql", "mariadb"];

const haveOnly = (
  databases: readonly Dialect[],
  names: string,
): Record<string, readonly Dialect[]> =>
  Object.fromEntries(names.split(" ").map((name) => [name, databases]));

/** Functions that only these databases have, by their names. */
const databasesByFunction: Record<string, readonly Dialect[]> = {
  ...haveOnly(
    ["postgresql"],
    "clock_timestamp gen_random_uuid nextval statement_timestamp timezone transaction_timestamp " +
      "uuid_generate_v1 uuid_generate_v4",
  ),
  ...haveOnly(["postgresql", ...mysqlFamily], "now"),
  ...haveOnly(mysqlFamily, "curdate curtime utc_timestamp uuid"),
  ...haveOnly(["mariadb"], "uuid_v4 uuid_v7"),
  ...haveOnly(["sqlite"], "randomblob unixepoch"),
  ...haveOnly(
    ["sqlserver"],
    "getdate getutcdate newid newsequentialid suser_sname sysdatetime sysdatetimeoffset " +
      "sysutcdatetime",
  ),
};

/** Operators that are words, and the databases that have them. */
const databasesByOperatorWord: Record<string, readonly Dialect[]> = {
  glob: ["sqlite"],
  ilike: ["postgresql"],
  regexp: mysqlFamily,
  rlike: mysqlFamily,
  similar: ["postgresql"],
};

/** Whether a value ends at the token, so what follows is an operator. */
function endsValue(token: Token | undefined): boolean {
  return (
    token !== undefined &&
    (token.kind !== "symbol" || isSymbol(token, ")") || isSymbol(token, "]")) &&
    !(
      token.kind === "word" &&
      /^(and|or|not|in|is|like|between|when|then|else)$/i.test(token.written)
    )
  );
}

/** The first function or operator of the expression that the database does not have, or null. */
export function foreignPartOf(dialect: Dialect, expression: string): string | null {
  const tokens = readTokens(dialect, expression);
  for (const [position, token] of tokens.entries()) {
    const previous = tokens[position - 1];
    const next = tokens[position + 1];
    if (token.kind === "word") {
      const name = token.written.toLowerCase();
      const isCalled = isSymbol(next, "(");
      const databases = isCalled
        ? Object.hasOwn(databasesByFunction, name) && databasesByFunction[name]
        : (endsValue(previous) || previous?.written.toLowerCase() === "not") &&
          next !== undefined &&
          Object.hasOwn(databasesByOperatorWord, name) &&
          databasesByOperatorWord[name];
      if (databases && !databases.includes(dialect)) {
        return isCalled ? `${name}()` : name.toUpperCase();
      }
    }
    if (dialect !== "postgresql") {
      if (isSymbol(token, ":") && isSymbol(next, ":") && next!.start === token.start + 1) {
        return "::";
      }
      if (isSymbol(token, "~") && endsValue(previous)) {
        return "~";
      }
    }
  }
  return null;
}

/**
 * The enum column that the check compares with a text that is none of its values, and the text: a
 * database with enum types reads every such text as a value. Null when there is none.
 */
export function comparedWithNoValue(
  dialect: Dialect,
  table: Table,
  expression: string,
  valuesOf: (column: Column) => readonly string[],
): { column: Column; text: string } | null {
  const tokens = readTokens(dialect, expression);
  for (const position of tokens.keys()) {
    const column =
      columnNameAt(dialect, table.name, tokens, position) &&
      table.columns.find(({ name }) => isNameOf(dialect, tokens[position]!, name));
    const values = column ? valuesOf(column) : [];
    if (!column || values.length === 0) {
      continue;
    }
    for (const step of [1, -1]) {
      let other = position + step;
      while (["=", "<", ">", "!"].some((symbol) => isSymbol(tokens[other], symbol))) {
        other += step;
      }
      const token = tokens[other];
      if (other === position + step || token?.kind !== "text" || !token.written.startsWith("'")) {
        continue;
      }
      const text = token.written.slice(1, -1).replaceAll("''", "'");
      if (!values.includes(text)) {
        return { column, text };
      }
    }
  }
  return null;
}

/** The values of an enum column, its own or its named enum's; none for an array. */
export function enumValuesOf({ type }: Column, enums: readonly Enum[]): readonly string[] {
  if (type.array_dims > 0) {
    return [];
  }
  if ("enum_id" in type) {
    return enums.find(({ id }) => id === type.enum_id)?.values.map(({ name }) => name) ?? [];
  }
  return type.name.toLowerCase() === "enum" ? (type.values ?? []) : [];
}
