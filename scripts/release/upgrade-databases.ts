// The databases a release is upgraded on (DR-08.1): SQLite in a data folder, and a PostgreSQL
// database of its own that is dropped afterwards. The upgrade itself is the same for both.
//
// The CI job that uses this installs no packages, so it talks to them with Bun's own clients.
import { Database } from "bun:sqlite";
import { SQL } from "bun";
import { join } from "node:path";

const sqliteFileName = "dbtablesketch.sqlite3";
/** Where the server's migrations are recorded, in both databases. */
const newestMigrationQuery = "SELECT MAX(version) AS newest_migration FROM _sqlx_migrations";

export type UpgradeDatabase = {
  /** The database as the summary line names it. */
  label: "SQLite" | "PostgreSQL";
  /** What a server needs besides its data folder to use it. */
  environment: Record<string, string>;
  /** What must not be printed. */
  secrets: string[];
  /** The version of the newest migration in it. Only for a time when no server runs. */
  readNewestMigration: () => Promise<number>;
  /** Removes what is outside of the data folder. */
  remove: () => Promise<void>;
};

export function sqliteDatabase(dataFolder: string): UpgradeDatabase {
  return {
    label: "SQLite",
    environment: {},
    secrets: [],
    readNewestMigration: async () => {
      const database = new Database(join(dataFolder, sqliteFileName), {
        readwrite: true,
        create: false,
      });
      try {
        return newestMigrationOf(database.query(newestMigrationQuery).all());
      } finally {
        database.close();
      }
    },
    remove: async () => {},
  };
}

/** The address of another database on the same PostgreSQL server. */
export function addressOfDatabase(serverAddress: string, databaseName: string): string {
  const address = new URL(serverAddress);
  address.pathname = `/${databaseName}`;
  return address.href;
}

/** The parts of a database address that must not be printed: itself, and its password. */
export function secretsOfAddress(address: string): string[] {
  const { password } = new URL(address);
  // The address first: without its password in it, it would not be found any more.
  return [address, password, decodeURIComponent(password)].filter((secret) => secret !== "");
}

/** Makes an empty database on the PostgreSQL server at `serverAddress`. */
export async function createPostgresDatabase(serverAddress: string): Promise<UpgradeDatabase> {
  // Letters, digits and underscores only, so it needs no quotes.
  const databaseName = `upgrade_${crypto.randomUUID().replaceAll("-", "_")}`;
  const databaseAddress = addressOfDatabase(serverAddress, databaseName);
  await queryPostgres(serverAddress, `CREATE DATABASE ${databaseName}`);
  return {
    label: "PostgreSQL",
    environment: { DBTABLESKETCH_DATABASE_URL: databaseAddress },
    secrets: secretsOfAddress(databaseAddress),
    readNewestMigration: async () =>
      newestMigrationOf(await queryPostgres(databaseAddress, newestMigrationQuery)),
    remove: async () => {
      // With force, since a server that was killed may still have connections.
      await queryPostgres(serverAddress, `DROP DATABASE ${databaseName} WITH (FORCE)`);
    },
  };
}

async function queryPostgres(address: string, query: string): Promise<unknown[]> {
  const connection = new SQL(address, { max: 1 });
  try {
    return [...(await connection.unsafe(query))];
  } finally {
    await connection.close();
  }
}

/** The number in the one row of `newestMigrationQuery`; PostgreSQL gives it as text. */
export function newestMigrationOf(rows: unknown[]): number {
  const [row] = rows as { newest_migration?: unknown }[];
  const newestMigration = Number(row?.newest_migration ?? Number.NaN);
  if (!Number.isSafeInteger(newestMigration)) {
    throw new Error("The database does not name its newest migration.");
  }
  return newestMigration;
}
