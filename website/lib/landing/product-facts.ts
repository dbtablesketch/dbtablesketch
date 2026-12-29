// What the static mode editor does today, as the landing page shows it (WS-02, the first beta in
// docs/plans/07-site.md). Every section reads its names, lists and counts from here, and
// product-facts.test.ts checks them against the app's own registries, so the page cannot say
// more than the app does.

/** A database, with the id the core uses for it as a diagram dialect. */
export type ProductDatabase = { id: string; name: string };

/** One file format, counted once whatever its dialects; `detail` is one short line about it. */
export type ProductFormat = { id: string; name: string; detail: string };

const mysql: ProductDatabase = { id: "mysql", name: "MySQL" };
const mariadb: ProductDatabase = { id: "mariadb", name: "MariaDB" };
const postgresql: ProductDatabase = { id: "postgresql", name: "PostgreSQL" };
const sqlite: ProductDatabase = { id: "sqlite", name: "SQLite" };
const sqlserver: ProductDatabase = { id: "sqlserver", name: "SQL Server" };

/** The databases a new diagram is drawn for, and the status bar switches a diagram between. */
export const designDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** The databases whose SQL dumps the importer reads. */
export const sqlImportDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** The databases SQL export writes. */
export const sqlExportDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** Every database the editor works with today: drawn for, imported or exported. */
export const supportedDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** Hosted databases whose schema dumps import with their dialect (DB-03). */
export const hostedDatabases: readonly string[] = [
  "Supabase",
  "Neon",
  "Amazon RDS for PostgreSQL",
  "PlanetScale",
  "Amazon RDS for MySQL",
];

/** `MySQL, MariaDB or PostgreSQL`: the names of databases or formats joined for a sentence. */
export function namesInSentence(entries: readonly { name: string }[], lastJoiner = "or"): string {
  const names = entries.map((entry) => entry.name);
  if (names.length < 2) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} ${lastJoiner} ${names.at(-1)}`;
}

/** What import reads; the ids are the importer registry's formats. */
export const importFormats: readonly ProductFormat[] = [
  {
    id: "sql",
    name: "SQL",
    detail: `Paste or drop a dump from ${namesInSentence(sqlImportDatabases)}.`,
  },
  { id: "dbml", name: "DBML", detail: "A .dbml file, with its groups, notes and records." },
  {
    id: "rails",
    name: "Rails schema.rb",
    detail: "The db/schema.rb of a Rails app, with its keys, indexes and enums.",
  },
  {
    id: "dbtablesketch",
    name: "JSON",
    detail: "A diagram file saved by DBTableSketch.",
  },
];

/** Where import takes a schema from; the ids are the import dialog's sources. */
export const importSources: readonly { id: string; name: string }[] = [
  { id: "paste", name: "pasted" },
  { id: "upload", name: "uploaded" },
  { id: "github", name: "fetched from a public GitHub repository" },
];

/** A format export writes; its id is the export registry's. */
export type ExportFormat = { id: string; name: string };

/** Export formats of one kind, with one short line about them. */
export type ExportFormatGroup = {
  id: string;
  name: string;
  detail: string;
  formats: readonly ExportFormat[];
};

/** What the editor writes, by kind, with SQL counted once whatever its dialects. */
export const exportFormatGroups: readonly ExportFormatGroup[] = [
  {
    id: "schema",
    name: "Schema",
    detail: `SQL for ${namesInSentence(sqlExportDatabases)}, DBML, or a JSON file to open again later.`,
    formats: [
      { id: "sql", name: "SQL" },
      { id: "json", name: "JSON" },
      { id: "dbml", name: "DBML" },
    ],
  },
  {
    id: "documentation",
    name: "Documentation",
    detail: "Every table and column, to paste into an AI assistant or to read as a PDF.",
    formats: [
      { id: "markdownForAi", name: "Markdown for AI" },
      { id: "dataDictionaryPdf", name: "Data dictionary (PDF)" },
    ],
  },
  {
    id: "migrations",
    name: "Migrations",
    detail: "For Laravel 13 and AdonisJS 7 or 6, or a draft.yaml for Laravel Blueprint.",
    formats: [
      { id: "laravelMigrations", name: "Laravel migrations" },
      { id: "laravelBlueprint", name: "Laravel Blueprint" },
      { id: "adonisMigrations", name: "AdonisJS migrations" },
    ],
  },
  {
    id: "images",
    name: "Images",
    detail: "The diagram as the canvas shows it, for docs, chats or print.",
    formats: [
      { id: "webp", name: "WebP" },
      { id: "png", name: "PNG" },
      { id: "jpg", name: "JPG" },
      { id: "svg", name: "SVG" },
      { id: "pdf", name: "PDF" },
    ],
  },
];

/** Every format the editor writes, in the order of its groups. */
export const exportFormats: readonly ExportFormat[] = exportFormatGroups.flatMap(
  (group) => group.formats,
);

/** The numbers the landing page shows, each the length of the list it links to. */
export const productCounts = {
  databases: supportedDatabases.length,
  importFormats: importFormats.length,
  exportFormats: exportFormats.length,
};
