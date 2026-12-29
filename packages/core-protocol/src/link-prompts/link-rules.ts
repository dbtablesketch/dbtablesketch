// How a link that holds a schema is written (PG-04, AL-01.3): the one source of the rules, the
// lengths and the `?driver=` names for the prompts, the website's file for agents and the app.
import type { Dialect } from "../generated/Dialect";

/**
 * The links a person or a program can write (PG-04): SQL, DBML, the address of a file or repository
 * on GitHub, and a patch (changes as JSON). The app itself makes one more kind, a snapshot's.
 */
export const writtenLinkKinds = ["ddl", "dbml", "gh", "patch"] as const;

export type WrittenLinkKind = (typeof writtenLinkKinds)[number];

/** What a chat's link holds: SQL, or a patch. */
export type PromptLinkKind = Extract<WrittenLinkKind, "ddl" | "patch">;

/** The address parameter that names a link's database: `?driver=pgsql` (DB-05.1). */
export const driverSearchParameter = "driver";

/** The `?driver=` value of each dialect (DB-05.1). */
export const driverOfDialect: Record<Dialect, string> = {
  postgresql: "pgsql",
  mysql: "mysql",
  mariadb: "mariadb",
  sqlite: "sqlite",
  sqlserver: "sqlsrv",
};

/** How a prompt writes each dialect's name. */
export const dialectNames: Record<Dialect, string> = {
  postgresql: "PostgreSQL",
  mysql: "MySQL",
  mariadb: "MariaDB",
  sqlite: "SQLite",
  sqlserver: "SQL Server",
};

/** The longest link a chat is asked for: chats cut long ones and make mistakes in them (D31). */
export const longestChatLinkLength = 8_000;

/**
 * A link longer than this is not made (CM-11.2, PG-07.2): every browser opens one this long, and
 * Safari none over about 80,000 characters.
 */
export const longestLinkLength = 64_000;

/**
 * The characters a link's text keeps as they are, in the words of the prompts. Every other one is
 * encoded, also those `encodeURIComponent` keeps (`_ * ~ ! ' ( )`): in the Markdown a chat writes
 * they end a link or change it.
 */
export const plainCharacters = [
  { inWords: "the letters A to Z and a to z", pattern: "A-Za-z" },
  { inWords: "the digits 0 to 9", pattern: "0-9" },
  { inWords: "the hyphen -", pattern: "\\-" },
  { inWords: "the period .", pattern: "." },
];

/** Each byte of the character's UTF-8 as `%` and two hexadecimal digits. */
function percentEncoded(character: string): string {
  return [...new TextEncoder().encode(character)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, "0")}`)
    .join("");
}

/** A link's text encoded by the rule the prompts give. */
export function encodeLinkText(text: string): string {
  // Made here and not beside the list, so a page that never encodes does not load it.
  const plain = plainCharacters.map(({ pattern }) => pattern).join("");
  return text.replace(new RegExp(`[^${plain}]`, "gu"), percentEncoded);
}

/** The app's address with the database: a new, empty diagram for it. */
export function newDiagramAddress(dialect: Dialect, appAddress: string): string {
  const address = new URL(appAddress);
  address.search = `${driverSearchParameter}=${driverOfDialect[dialect]}`;
  address.hash = "";
  return address.href;
}

/** What a link has before its text: `<app address>?driver=pgsql#ddl=`. */
export function linkStart(kind: WrittenLinkKind, dialect: Dialect, appAddress: string): string {
  return `${newDiagramAddress(dialect, appAddress)}#${kind}=`;
}

/** The whole link that opens the text as a new diagram. */
export function writeLink(
  kind: WrittenLinkKind,
  dialect: Dialect,
  appAddress: string,
  text: string,
): string {
  return linkStart(kind, dialect, appAddress) + encodeLinkText(text);
}
