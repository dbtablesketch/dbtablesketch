// Upgrades a server of every published release (DR-08.1; docs/plans/08-releases.md, Before
// 1.0.0):
//
//     DBTABLESKETCH_UPGRADE_DATABASE_URL=postgres://... \
//       bun scripts/release/release-upgrades.ts --new-binary target/debug/dbtablesketch
//
// The variable names a PostgreSQL server on which databases may be made; each upgrade gets an empty
// one, dropped afterwards. Each release GitHub lists is upgraded on SQLite and on PostgreSQL.
//
// For each it starts the release's Linux binary, from its archive or its Docker image, on an empty data folder and database,
// makes accounts, settings, diagrams, versions, a share link and a snapshot over the release's own
// API and reads them all. Then it stops the server, starts the new binary on the same folder and
// reads them again with the same session cookies: every value has to be there still. It saves a
// diagram and signs in, so that writing works too. At last the old binary is started once more, by
// mistake: it has to refuse the upgraded database and leave it as it is, which the new server then
// shows. Any problem exits 1.
//
// Passwords are made at run time. Neither they, a session cookie nor the database's address are
// printed, and a difference is named by its path, never by its value.
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { sessionCookieFrom } from "../ci/docker-image-checks";
import { compareVersions, parseVersion, type Version } from "../version";
import { diagramChangesOnPurpose, missingFields } from "./missing-fields";
import {
  downloadReleaseBinary,
  fetchPublishedReleases,
  type PublishedRelease,
} from "./published-releases";
import {
  readReleaseFileNames,
  releaseFileName,
  releaseFilesFolder,
  releasesWithoutFile,
} from "./release-files";
import {
  createPostgresDatabase,
  secretsOfAddress,
  sqliteDatabase,
  type UpgradeDatabase,
} from "./upgrade-databases";

const repositoryRoot = join(import.meta.dir, "..", "..");
const healthyWithinMilliseconds = 30_000;
const stoppedWithinMilliseconds = 30_000;
const requestTimeoutMilliseconds = 30_000;
const shownLogLines = 40;
const databaseAddressVariable = "DBTABLESKETCH_UPGRADE_DATABASE_URL";

type JsonObject = Record<string, unknown>;

// Pure decisions

/** Share links and snapshots came with this release; every later one is taken to have them. */
const firstReleaseWithSharing = "0.1.0-beta.2";

/** Whether a release has share links and snapshots. */
export function hasSharing(version: Version): boolean {
  const firstVersion = parseVersion(firstReleaseWithSharing);
  return firstVersion !== null && compareVersions(version, firstVersion) >= 0;
}

/** A value other than the default for each instance setting a release may have. */
const changedSettings: JsonObject = {
  sign_up_open: true,
  invitations_create_accounts: false,
  playground_open: false,
  playground_table_cap: 40,
  snapshot_expiry: true,
  api_open: false,
  api_requests_per_minute: 600,
  mcp_anonymous: true,
  // Not "daily", with which the server asks GitHub by itself.
  update_check: "manual",
  audit_days: 90,
};

/** The new values for the settings an old server has, and the ones this script has no value for. */
export function settingsToChange(settings: JsonObject): {
  changes: JsonObject;
  unknownKeys: string[];
} {
  const keys = Object.keys(settings);
  return {
    changes: Object.fromEntries(
      keys.filter((key) => key in changedSettings).map((key) => [key, changedSettings[key]]),
    ),
    unknownKeys: keys.filter((key) => !(key in changedSettings)),
  };
}

/** What a server answers, by a name for each question. */
export type ServerAnswers = Record<string, unknown>;

function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * The path of everything the old server answered that the new one does not. A diagram's document
 * is compared by itself, since its upgrade steps change some fields on purpose.
 */
export function answerDifferences(before: ServerAnswers, after: ServerAnswers): string[] {
  return Object.entries(before).flatMap(([name, answerBefore]) => {
    if (!Object.hasOwn(after, name)) {
      return [`${name}: gone`];
    }
    const answerAfter = after[name];
    if (
      !isJsonObject(answerBefore) ||
      !isJsonObject(answerAfter) ||
      !isJsonObject(answerBefore.document) ||
      !isJsonObject(answerAfter.document)
    ) {
      return missingFields(answerBefore, answerAfter).map((problem) => `${name} ${problem}`);
    }
    const { document: documentBefore, ...restBefore } = answerBefore;
    const { document: documentAfter, ...restAfter } = answerAfter;
    const changesOnPurpose = diagramChangesOnPurpose(Number(documentBefore.format_version));
    return [
      ...missingFields(restBefore, restAfter).map((problem) => `${name} ${problem}`),
      ...missingFields(documentBefore, documentAfter, changesOnPurpose).map(
        (problem) => `${name} /document${problem}`,
      ),
    ];
  });
}

/** The text with every secret in it replaced. */
export function withoutSecrets(text: string, secrets: readonly string[]): string {
  return secrets
    .filter((secret) => secret !== "")
    .reduce((cleaned, secret) => cleaned.replaceAll(secret, "[secret]"), text);
}

/** What a server says that finds a database of a newer one (SV-07.3). */
const refusalMessage = "was migrated by a newer version";

/** Why an old server's end on an upgraded database is not the refusal it should be, or null. */
export function refusalProblem(exitCode: number, logText: string): string | null {
  if (exitCode !== 1) {
    return `it ended with code ${exitCode}, not 1`;
  }
  return logText.includes(refusalMessage)
    ? null
    : `it did not say that the database ${refusalMessage}`;
}

/**
 * Why the published releases cannot all be upgraded for want of a diagram file (DR-08.3), or null.
 * A file without a release is no problem: the release pull request adds it before there is one.
 */
export function missingFileProblem(releaseNames: string[], fileNames: string[]): string | null {
  const namesWithoutFile = releasesWithoutFile(releaseNames, fileNames);
  return namesWithoutFile.length === 0
    ? null
    : `No diagram file in ${releaseFilesFolder} for: ${namesWithoutFile.join(", ")} (packages/file-format/fixtures/README.md says how to add it).`;
}

// The servers

/** A server that ended by itself before it was healthy. */
class ServerEndedError extends Error {
  constructor(
    label: string,
    readonly exitCode: number,
    readonly logText: string,
  ) {
    super(`${label} exited with code ${exitCode} before it was healthy.\n${logText}`);
  }
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.once("error", rejectPort);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => resolvePort(port));
    });
  });
}

class RunningServer {
  private constructor(
    private readonly label: string,
    readonly baseUrl: string,
    private readonly serverProcess: Bun.Subprocess,
    private readonly logPaths: string[],
  ) {}

  /** Starts a binary on a data folder, a database and a free port, and waits until it is healthy. */
  static async start({
    label,
    binaryPath,
    dataFolder,
    database,
    logFolder,
  }: {
    label: string;
    binaryPath: string;
    dataFolder: string;
    database: UpgradeDatabase;
    logFolder: string;
  }): Promise<RunningServer> {
    mkdirSync(logFolder);
    const logPaths = ["output", "errors"].map((name) => join(logFolder, `${name}.log`));
    const [outputPath = "", errorsPath = ""] = logPaths;
    const port = await freePort();
    const serverProcess = Bun.spawn([binaryPath], {
      cwd: logFolder,
      // Only what it needs: a downloaded binary gets none of the job's variables, the token least.
      env: {
        PATH: process.env.PATH ?? "",
        DBTABLESKETCH_DATA_DIR: dataFolder,
        DBTABLESKETCH_HOST: "127.0.0.1",
        DBTABLESKETCH_PORT: String(port),
        ...database.environment,
      },
      stdout: Bun.file(outputPath),
      stderr: Bun.file(errorsPath),
    });
    const server = new RunningServer(label, `http://127.0.0.1:${port}`, serverProcess, logPaths);
    try {
      await server.waitUntilHealthy();
    } catch (error) {
      await server.kill();
      if (error instanceof ServerEndedError) {
        throw error;
      }
      throw new Error(`${(error as Error).message}\n${server.lastLogLines()}`, { cause: error });
    }
    return server;
  }

  private async waitUntilHealthy(): Promise<void> {
    const startedAt = Date.now();
    while (Date.now() - startedAt < healthyWithinMilliseconds) {
      if (this.serverProcess.exitCode !== null) {
        throw new ServerEndedError(this.label, this.serverProcess.exitCode, this.lastLogLines());
      }
      const response = await fetch(`${this.baseUrl}/api/health`, {
        signal: AbortSignal.timeout(2_000),
      }).catch(() => null);
      if (response?.status === 200) {
        return;
      }
      await Bun.sleep(100);
    }
    throw new Error(
      `${this.label} is not healthy within ${healthyWithinMilliseconds / 1000} seconds.`,
    );
  }

  /** Stops the server as an administrator does, with SIGTERM, and waits for its end. */
  async stop(): Promise<void> {
    this.serverProcess.kill("SIGTERM");
    const patience = Promise.withResolvers<null>();
    const patienceTimer = setTimeout(() => patience.resolve(null), stoppedWithinMilliseconds);
    const exitCode = await Promise.race([this.serverProcess.exited, patience.promise]);
    // Otherwise the script would go on until the timer ends, long after the last upgrade.
    clearTimeout(patienceTimer);
    if (exitCode === null) {
      throw new Error(
        `${this.label} did not stop within ${stoppedWithinMilliseconds / 1000} seconds of SIGTERM.`,
      );
    }
    if (exitCode !== 0) {
      throw new Error(`${this.label} ended with code ${exitCode} after SIGTERM.`);
    }
  }

  async kill(): Promise<void> {
    this.serverProcess.kill("SIGKILL");
    await this.serverProcess.exited;
  }

  lastLogLines(): string {
    const lines = this.logPaths.flatMap((path) =>
      readFileSync(path, "utf8").trim().split("\n").slice(-shownLogLines),
    );
    return [`Last log lines of ${this.label}:`, ...lines].join("\n");
  }
}

/** One person's requests to a server; without a cookie, a visitor's. */
export class ApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly sessionCookie: string | null = null,
  ) {}

  async send(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    expectedStatus: number,
    body?: unknown,
  ): Promise<Response> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        ...(this.sessionCookie === null ? {} : { cookie: this.sessionCookie }),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(requestTimeoutMilliseconds),
    });
    if (response.status !== expectedStatus) {
      const answer = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      const errorCode = answer?.error?.code ?? "no error code";
      throw new Error(
        `${method} ${path} answered ${response.status} (${errorCode}), not ${expectedStatus}.`,
      );
    }
    return response;
  }

  async read<Answer = unknown>(path: string): Promise<Answer> {
    return (await (await this.send("GET", path, 200)).json()) as Answer;
  }

  async write<Answer = unknown>(
    method: "POST" | "PUT",
    path: string,
    expectedStatus: number,
    body: unknown,
  ): Promise<Answer> {
    return (await (await this.send(method, path, expectedStatus, body)).json()) as Answer;
  }
}

// What is made and read

type Account = { email: string; password: string; sessionCookie: string };

/** What the old server was filled with, by which the new one is asked for it. */
export type MadeContent = {
  admin: Account;
  member: Account;
  diagramIds: string[];
  memberDiagramId: string;
  versions: { diagramId: string; versionId: string }[];
  shareId: string | null;
  snapshotId: string | null;
  changedSettingCount: number;
  unknownSettingKeys: string[];
};

async function makeAccount(
  baseUrl: string,
  path: "/api/setup" | "/api/auth/sign-up",
  name: string,
  secrets: string[],
): Promise<Account> {
  const email = `${name.toLowerCase()}@example.com`;
  const password = `upgrade-${crypto.randomUUID()}`;
  secrets.push(password);
  const response = await new ApiClient(baseUrl).send("POST", path, 201, { name, email, password });
  const sessionCookie = sessionCookieFrom(response.headers.getSetCookie());
  if (sessionCookie === null) {
    throw new Error(`POST ${path} gave no session cookie.`);
  }
  secrets.push(sessionCookie, sessionCookie.slice(sessionCookie.indexOf("=") + 1));
  return { email, password, sessionCookie };
}

/** Fills the old server over its own API. */
export async function makeContent(
  baseUrl: string,
  release: Pick<PublishedRelease, "name" | "version">,
  secrets: string[],
): Promise<MadeContent> {
  const releaseFile = JSON.parse(
    readFileSync(join(repositoryRoot, releaseFilesFolder, releaseFileName(release.name)), "utf8"),
  ) as JsonObject & { id: string };
  const newDiagram = (name: string) => ({ ...releaseFile, id: Bun.randomUUIDv7(), name });

  const admin = await makeAccount(baseUrl, "/api/setup", "Admin", secrets);
  const adminClient = new ApiClient(baseUrl, admin.sessionCookie);
  await adminClient.write("PUT", "/api/instance/settings", 200, { sign_up_open: true });
  const member = await makeAccount(baseUrl, "/api/auth/sign-up", "Member", secrets);
  const memberClient = new ApiClient(baseUrl, member.sessionCookie);

  await adminClient.write("POST", "/api/diagrams", 201, releaseFile);
  await adminClient.send("PUT", `/api/diagrams/${releaseFile.id}/favorite`, 204);
  const memberDiagram = newDiagram("The member's diagram");
  await memberClient.write("POST", "/api/diagrams", 201, memberDiagram);

  // Saved once more after the version, so the version and the diagram hold different documents.
  const savedDiagram = newDiagram("Saved twice");
  const savedDiagramPath = `/api/diagrams/${savedDiagram.id}`;
  const created = await adminClient.write<{ revision: number }>(
    "POST",
    "/api/diagrams",
    201,
    savedDiagram,
  );
  const firstSave = await adminClient.write<{ revision: number }>(
    "PUT",
    `${savedDiagramPath}?base_revision=${created.revision}`,
    200,
    { ...savedDiagram, description: "As it was tagged." },
  );
  const version = await adminClient.write<{ version_id: string }>(
    "POST",
    `${savedDiagramPath}/versions`,
    201,
    { name: "Before the upgrade", note: "Made by the old server.", revision: firstSave.revision },
  );
  await adminClient.write("PUT", `${savedDiagramPath}?base_revision=${firstSave.revision}`, 200, {
    ...savedDiagram,
    description: "As it was saved last.",
  });

  let shareId: string | null = null;
  let snapshotId: string | null = null;
  if (hasSharing(release.version)) {
    const access = await adminClient.write<{ share_id: string }>(
      "PUT",
      `${savedDiagramPath}/visibility`,
      200,
      { visibility: "public" },
    );
    shareId = access.share_id;
    const snapshot = await new ApiClient(baseUrl).write<{ snapshot_id: string }>(
      "POST",
      "/api/snapshots",
      201,
      newDiagram("A snapshot"),
    );
    snapshotId = snapshot.snapshot_id;
  }

  // Last, since they close the playground, which makes the snapshots.
  const { changes, unknownKeys } = settingsToChange(
    await adminClient.read<JsonObject>("/api/instance/settings"),
  );
  await adminClient.write("PUT", "/api/instance/settings", 200, changes);
  const unsavedSettings = missingFields(
    changes,
    await adminClient.read<JsonObject>("/api/instance/settings"),
  );
  if (unsavedSettings.length > 0) {
    throw new Error(`The old server did not keep its settings: ${unsavedSettings.join(", ")}.`);
  }

  return {
    admin,
    member,
    diagramIds: [releaseFile.id, savedDiagram.id],
    memberDiagramId: memberDiagram.id,
    versions: [{ diagramId: savedDiagram.id, versionId: version.version_id }],
    shareId,
    snapshotId,
    changedSettingCount: Object.keys(changes).length,
    unknownSettingKeys: unknownKeys,
  };
}

/** Asks a server for everything that was made, with the cookies the old server gave. */
export async function readAnswers(baseUrl: string, content: MadeContent): Promise<ServerAnswers> {
  const adminClient = new ApiClient(baseUrl, content.admin.sessionCookie);
  const memberClient = new ApiClient(baseUrl, content.member.sessionCookie);
  const visitorClient = new ApiClient(baseUrl);
  const answers: ServerAnswers = {
    "the admin's session": await adminClient.read("/api/auth/session"),
    "the member's session": await memberClient.read("/api/auth/session"),
    "the instance settings": await adminClient.read("/api/instance/settings"),
    "the admin's list": await adminClient.read("/api/diagrams"),
    "the member's list": await memberClient.read("/api/diagrams"),
    "the member's diagram": await memberClient.read(`/api/diagrams/${content.memberDiagramId}`),
  };
  for (const diagramId of content.diagramIds) {
    answers[`diagram ${diagramId}`] = await adminClient.read(`/api/diagrams/${diagramId}`);
    answers[`the versions of ${diagramId}`] = await adminClient.read(
      `/api/diagrams/${diagramId}/versions`,
    );
  }
  for (const { diagramId, versionId } of content.versions) {
    answers[`version ${versionId}`] = await adminClient.read(
      `/api/diagrams/${diagramId}/versions/${versionId}`,
    );
  }
  if (content.shareId !== null) {
    answers["the shared diagram"] = await visitorClient.read(`/api/shared/${content.shareId}`);
    answers["the shared versions"] = await visitorClient.read(
      `/api/shared/${content.shareId}/versions`,
    );
  }
  if (content.snapshotId !== null) {
    answers["the snapshot"] = await visitorClient.read(`/api/snapshots/${content.snapshotId}`);
  }
  return answers;
}

/** Saves a diagram and signs in with the old password on the upgraded server. */
export async function checkWriting(baseUrl: string, content: MadeContent): Promise<void> {
  const memberClient = new ApiClient(baseUrl, content.member.sessionCookie);
  const diagramPath = `/api/diagrams/${content.memberDiagramId}`;
  type StoredDiagram = { revision: number; document: JsonObject };
  const stored = await memberClient.read<StoredDiagram>(diagramPath);
  const changedDocument = { ...stored.document, description: "Saved after the upgrade." };
  await memberClient.write(
    "PUT",
    `${diagramPath}?base_revision=${stored.revision}`,
    200,
    changedDocument,
  );
  const saved = await memberClient.read<StoredDiagram>(diagramPath);
  const problems = missingFields(changedDocument, saved.document);
  if (saved.revision <= stored.revision || problems.length > 0) {
    throw new Error(
      `A diagram saved after the upgrade does not read as it was saved: ${problems.join(", ") || "/revision: not raised"}.`,
    );
  }
  await new ApiClient(baseUrl).send("POST", "/api/auth/sign-in", 200, {
    email: content.member.email,
    password: content.member.password,
  });
}

/** Starts the old server on the upgraded database, as by mistake; it has to refuse it. */
async function checkRefusal(startOldServer: () => Promise<RunningServer>): Promise<void> {
  let server: RunningServer;
  try {
    server = await startOldServer();
  } catch (error) {
    if (!(error instanceof ServerEndedError)) {
      throw error;
    }
    const problem = refusalProblem(error.exitCode, error.logText);
    if (problem !== null) {
      throw new Error(
        `The old server does not refuse the new database: ${problem}.\n${error.logText}`,
        {
          cause: error,
        },
      );
    }
    return;
  }
  await server.kill();
  throw new Error("The old server started on the database the new one has upgraded.");
}

/** Upgrades one release on one database; gives its summary line, throws on the first problem. */
export async function upgradeRelease({
  release,
  oldBinaryPath,
  newBinaryPath,
  makeDatabase,
  databaseLabel,
}: {
  release: PublishedRelease;
  oldBinaryPath: string;
  newBinaryPath: string;
  makeDatabase: (dataFolder: string) => Promise<UpgradeDatabase>;
  databaseLabel: UpgradeDatabase["label"];
}): Promise<string> {
  const startedAt = Date.now();
  const folder = mkdtempSync(join(tmpdir(), "dbtablesketch-upgrade-"));
  const dataFolder = join(folder, "data");
  mkdirSync(dataFolder);
  const secrets: string[] = [];
  let database: UpgradeDatabase | null = null;
  let server: RunningServer | null = null;
  try {
    const upgradeDatabase = await makeDatabase(dataFolder);
    database = upgradeDatabase;
    secrets.push(...upgradeDatabase.secrets);
    const startServer = (label: string, binaryPath: string, logFolderName: string) =>
      RunningServer.start({
        label,
        binaryPath,
        dataFolder,
        database: upgradeDatabase,
        logFolder: join(folder, logFolderName),
      });

    server = await startServer(`the server ${release.name}`, oldBinaryPath, "old-server");
    const content = await makeContent(server.baseUrl, release, secrets);
    const answersBefore = await readAnswers(server.baseUrl, content);
    await server.stop();
    server = null;
    const oldMigration = await upgradeDatabase.readNewestMigration();

    server = await startServer(
      `the new server on the data of ${release.name}`,
      newBinaryPath,
      "new-server",
    );
    const differences = answerDifferences(
      answersBefore,
      await readAnswers(server.baseUrl, content),
    );
    if (differences.length > 0) {
      throw new Error(`The upgrade lost or changed: ${differences.join("; ")}.`);
    }
    await checkWriting(server.baseUrl, content);
    const answersAfterWriting = await readAnswers(server.baseUrl, content);
    await server.stop();
    server = null;
    const newMigration = await upgradeDatabase.readNewestMigration();

    // Right after a release the new server may have no migration the release lacks: then the
    // database is the release's own still, and there is nothing to refuse.
    const isDatabaseNewer = newMigration > oldMigration;
    if (isDatabaseNewer) {
      await checkRefusal(() =>
        startServer(`the server ${release.name}, by mistake`, oldBinaryPath, "old-server-again"),
      );
      server = await startServer(
        `the new server after the server ${release.name} was started by mistake`,
        newBinaryPath,
        "new-server-again",
      );
      const changesByMistake = answerDifferences(
        answersAfterWriting,
        await readAnswers(server.baseUrl, content),
      );
      if (changesByMistake.length > 0) {
        throw new Error(`The refused start lost or changed: ${changesByMistake.join("; ")}.`);
      }
      await server.stop();
      server = null;
    }

    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    const unknownSettings =
      content.unknownSettingKeys.length === 0
        ? ""
        : ` (left at the default, since this script has no other value: ${content.unknownSettingKeys.join(", ")})`;
    return [
      `ok   ${release.name} upgraded on ${databaseLabel} in ${seconds} s: 2 sessions, 3 diagrams`,
      `${content.versions.length} version`,
      `${content.changedSettingCount} changed settings${unknownSettings}`,
      content.shareId === null ? "no share links yet" : "a share link and a snapshot",
      `${Object.keys(answersBefore).length} answers as before, saving and signing in work`,
      isDatabaseNewer
        ? `the old server refuses the new database (migration ${oldMigration} to ${newMigration}) and leaves it as it was`
        : `no new migration after ${oldMigration}, so nothing for the old server to refuse`,
    ].join(", ");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const logLines = server === null ? "" : `\n${server.lastLogLines()}`;
    // eslint-disable-next-line preserve-caught-error -- the cause would still hold the secrets
    throw new Error(
      withoutSecrets(`FAIL ${release.name} on ${databaseLabel}: ${message}${logLines}`, secrets),
    );
  } finally {
    await server?.kill();
    // Not thrown, since it would hide the problem the upgrade had.
    await database?.remove().catch((error: Error) => {
      console.error(withoutSecrets(`A database was not removed: ${error.message}`, secrets));
    });
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Upgrades one release on both databases, one after the other, and prints a line for each. */
async function upgradeReleaseOnBoth(
  release: PublishedRelease,
  newBinaryPath: string,
  postgresAddress: string,
): Promise<void> {
  const downloadFolder = mkdtempSync(join(tmpdir(), "dbtablesketch-release-"));
  try {
    const oldBinaryPath = await downloadReleaseBinary(release, join(downloadFolder, "release"));
    const binaries = { release, oldBinaryPath, newBinaryPath };
    console.log(
      await upgradeRelease({
        ...binaries,
        databaseLabel: "SQLite",
        makeDatabase: async (dataFolder) => sqliteDatabase(dataFolder),
      }),
    );
    console.log(
      await upgradeRelease({
        ...binaries,
        databaseLabel: "PostgreSQL",
        makeDatabase: () => createPostgresDatabase(postgresAddress),
      }),
    );
  } finally {
    rmSync(downloadFolder, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { "new-binary": { type: "string" } },
  });
  const newBinaryPath = values["new-binary"];
  const postgresAddress = process.env[databaseAddressVariable];
  if (!newBinaryPath || !postgresAddress || !URL.canParse(postgresAddress)) {
    console.error(
      `Usage: ${databaseAddressVariable}=postgres://... bun scripts/release/release-upgrades.ts --new-binary <path>`,
    );
    process.exit(2);
  }
  try {
    const releases = await fetchPublishedReleases();
    const releaseNames = releases.map((release) => release.name);
    console.log(`Published releases: ${releaseNames.join(", ")}`);
    const fileProblem = missingFileProblem(releaseNames, readReleaseFileNames());
    if (fileProblem !== null) {
      throw new Error(fileProblem);
    }
    for (const release of releases) {
      await upgradeReleaseOnBoth(release, resolve(newBinaryPath), postgresAddress);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(withoutSecrets(message, secretsOfAddress(postgresAddress)));
    process.exit(1);
  }
}
