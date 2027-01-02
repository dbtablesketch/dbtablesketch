// The words people type into a search engine for a tool like this one, and where the landing page
// says them. search-engines.spec.ts finds each one on the built page, so a new text cannot lose
// them unnoticed. Sections that only show with a release (WS-07.9) have none here.

/** `heading` is an h1, h2 or h3; `text` is everything else a person reads on the page. */
export type SearchPhrasePlace = "title" | "heading" | "text";

export type SearchPhrase = { phrase: string; where: SearchPhrasePlace };

/** Upper and lower case do not matter. */
export const searchPhrases: readonly SearchPhrase[] = [
  { phrase: "free online ER diagram tool", where: "title" },
  { phrase: "open source", where: "title" },
  { phrase: "ER diagram editor", where: "heading" },
  { phrase: "SQL to ER diagram", where: "heading" },
  { phrase: "write it in DBML", where: "heading" },
  { phrase: "database schema with AI", where: "heading" },
  { phrase: "PostgreSQL and MySQL ER diagrams", where: "heading" },
  { phrase: "database design tool", where: "heading" },
  { phrase: "ER diagram (ERD)", where: "heading" },
  { phrase: "draw your ERD", where: "text" },
  { phrase: "free, open source ER diagram tool", where: "text" },
  { phrase: "online database diagram", where: "text" },
  { phrase: "database schema designer", where: "text" },
  { phrase: "visualize your database schema", where: "text" },
  { phrase: "DBML editor", where: "text" },
  { phrase: "MySQL", where: "text" },
  { phrase: "MariaDB", where: "text" },
  { phrase: "PostgreSQL", where: "text" },
  { phrase: "SQLite", where: "text" },
  { phrase: "SQL Server", where: "text" },
  { phrase: "schema.rb", where: "text" },
  { phrase: "Laravel", where: "text" },
  { phrase: "AdonisJS migrations", where: "text" },
  { phrase: "data dictionary", where: "text" },
];
