// Follows the docs for a server without Docker on the system it runs on (DR-08.9):
//
//     bun scripts/ci/binaries-page.ts <archive> --version <version>
//
// The commands are read out of docs/wiki/self-hosting/binaries.md and run as they stand there, with
// this version and this system's file in place of the example's: check the download, unpack it,
// start the server. Then, as the other pages say: fill it, stop it with Ctrl+C, copy its data folder,
// lose a diagram, put the copy back, set a new password with the server running, and start it with a
// settings file. The folder has a space in its name, as a person's may have.
//
// `gh attestation verify` is not run here, since only a published file has an attestation; release.yml
// runs it on the release (verify). Nor can a script click what macOS asks about a file that a browser
// has downloaded.
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";

import { releaseTargets, type ReleaseTarget } from "../release/release-assets";
import {
  ApiClient,
  checkWriting,
  makeContent,
  readAnswers,
  withoutSecrets,
} from "../release/release-upgrades";
import { parseVersion } from "../version";
import {
  damageServer,
  findBlock,
  pagesFolder,
  requireNoDifferences,
  restoreDifferences,
  serverUrl,
} from "./backup-page";
import { environmentWithoutSettings, PageServer } from "./page-server";

const binariesPage = "binaries.md";
const accountsPage = "accounts-and-settings.md";
const versionInPage = "1.0.0";
const linuxFileInPage = `dbtablesketch-${versionInPage}-x86_64-unknown-linux-musl.tar.gz`;
const dataFolderName = "data";

type System = ReleaseTarget["os"];

export type DownloadCommands = { check: string; unpack: string; start: string };

/** The page's commands for a system, for the file with this name. */
export function readDownloadCommands(
  markdown: string,
  system: System,
  archiveName: string,
): DownloadCommands {
  const isWindows = system === "windows";
  const language = isWindows ? "powershell" : "sh";
  const block = (heading: string, startsWith: string) =>
    findBlock(binariesPage, markdown, { headings: [heading], language, startsWith });
  const check = block(
    "Check the download",
    { linux: "sha256sum", macos: "shasum", windows: "(Get-FileHash" }[system],
  );
  const startLines = block("Start it", "tar").split("\n");
  const [unpack = "", start = ""] = startLines;
  if (startLines.length !== 2) {
    throw new Error(`${binariesPage} starts the server with ${startLines.length} lines, not 2.`);
  }
  const fileInPage = isWindows
    ? `dbtablesketch-${versionInPage}-x86_64-pc-windows-msvc.zip`
    : linuxFileInPage;
  if (!unpack.includes(fileInPage)) {
    throw new Error(`${binariesPage} does not unpack ${fileInPage}.`);
  }
  return {
    check: check.replaceAll(fileInPage, archiveName),
    unpack: unpack.replaceAll(fileInPage, archiveName),
    start,
  };
}

/** The page's lines that send a new password in a PowerShell script, for the person with this email. */
export function readPowerShellReset(markdown: string, email: string): string {
  const lines = findBlock(accountsPage, markdown, {
    headings: ["A forgotten password"],
    language: "powershell",
    startsWith: "$OutputEncoding",
  });
  const [passwordInPage, emailInPage] = ["$newPassword", "ana@example.com"];
  if (!lines.includes(`\n${passwordInPage} | `) || !lines.includes(` ${emailInPage} `)) {
    throw new Error(`${accountsPage} does not send ${passwordInPage} for ${emailInPage}.`);
  }
  return lines.replace(passwordInPage, "$env:NEW_PASSWORD").replace(emailInPage, email);
}

/** Why what the check printed does not say that the file is whole, or null. */
export function checkProblem(
  system: System,
  printed: string,
  archiveName: string,
  sha256: string,
): string | null {
  const isWhole =
    system === "windows"
      ? printed.trim().toLowerCase() === sha256
      : printed.split("\n").includes(`${archiveName}: OK`);
  return isWhole ? null : `The check of the download printed "${printed.trim()}".`;
}

/** The target whose archive this is, by the end of its name as the page's table has it. */
export function targetOfArchive(archiveName: string): ReleaseTarget {
  const target = releaseTargets.find(({ target, archiveFormat }) =>
    archiveName.endsWith(`-${target}.${archiveFormat}`),
  );
  if (target === undefined) {
    throw new Error(`${archiveName} is no archive of a server.`);
  }
  return target;
}

/**
 * Runs a line as a person does in the system's terminal; gives what it printed. The line is printed
 * too, so a secret goes into a variable of its own.
 */
function runLine(
  line: string,
  folder: string,
  variables: Record<string, string> = {},
  powerShell = "powershell",
): string {
  const isWindows = process.platform === "win32";
  const system32 = join(process.env.SystemRoot ?? "C:\\Windows", "System32");
  const environment = { ...environmentWithoutSettings(), ...variables };
  const result = Bun.spawnSync(
    isWindows
      ? [powerShell, "-NoProfile", "-Command", `${line}; exit $LASTEXITCODE`]
      : ["bash", "-euo", "pipefail", "-c", line],
    {
      cwd: folder,
      // A job's bash puts its own tar before the one Windows has, which alone reads a zip.
      env: isWindows
        ? { ...environment, PATH: `${system32};${environment.PATH ?? environment.Path ?? ""}` }
        : environment,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    },
  );
  console.log(line.replace(/^/gm, "$ "));
  const printed = result.stdout.toString().replaceAll("\r\n", "\n");
  if (!result.success) {
    throw new Error(
      `"${line}" ended with ${result.exitCode}: ${printed}${result.stderr.toString()}`,
    );
  }
  return printed;
}

function requirePrinted(printed: string, expected: string, line: string): void {
  if (!printed.includes(expected)) {
    throw new Error(`"${line}" does not print "${expected}".`);
  }
}

function pass(message: string): void {
  console.log(`ok   ${message}`);
}

async function followPages(archivePath: string, version: string, secrets: string[]): Promise<void> {
  const parsedVersion = parseVersion(version);
  if (parsedVersion === null) {
    throw new Error(`"${version}" is no version.`);
  }
  const archiveName = basename(archivePath);
  const { os: system } = targetOfArchive(archiveName);
  const readPage = (pageName: string) => readFileSync(join(pagesFolder, pageName), "utf8");
  const commands = readDownloadCommands(readPage(binariesPage), system, archiveName);
  const folder = mkdtempSync(join(tmpdir(), "dbtablesketch my downloads "));
  const dataFolder = join(folder, dataFolderName);
  const copiedFolder = join(folder, "data of yesterday");
  let server: PageServer | null = null;
  const startServer = async (line = commands.start, address = serverUrl) => {
    console.log(`$ ${line}`);
    server = await PageServer.start(line, folder, address);
  };
  const stopServer = async () => {
    await server?.pressCtrlC();
    server = null;
  };
  try {
    copyFileSync(archivePath, join(folder, archiveName));
    const sha256 = createHash("sha256").update(readFileSync(archivePath)).digest("hex");
    // A release's list names the files of the other systems too, which nobody downloads.
    writeFileSync(
      join(folder, "SHA256SUMS"),
      `${"0".repeat(64)}  ${archiveName}.of-another-system\n${sha256}  ${archiveName}\n`,
    );
    const problem = checkProblem(system, runLine(commands.check, folder), archiveName, sha256);
    if (problem !== null) {
      throw new Error(problem);
    }
    pass("the download is checked with the system's own command");
    runLine(commands.unpack, folder);

    const versionLine = `${commands.start} --version`;
    requirePrinted(runLine(versionLine, folder), `dbtablesketch ${version}`, versionLine);
    const helpLine = `${commands.start} --help`;
    requirePrinted(runLine(helpLine, folder), "--data-dir", helpLine);

    await startServer();
    if (!existsSync(join(dataFolder, "dbtablesketch.sqlite3"))) {
      throw new Error(`The server did not make its database in ${dataFolder}.`);
    }
    const content = await makeContent(
      serverUrl,
      { name: version, version: parsedVersion },
      secrets,
    );
    const answersBefore = await readAnswers(serverUrl, content);
    await stopServer();
    pass("it starts, makes its data folder, takes diagrams and ends on Ctrl+C");

    // backup-and-upgrade.md, SQLite without Docker.
    cpSync(dataFolder, copiedFolder, { recursive: true });
    await startServer();
    await damageServer(content);
    await stopServer();
    rmSync(dataFolder, { recursive: true });
    cpSync(copiedFolder, dataFolder, { recursive: true });
    await startServer();
    requireNoDifferences(
      restoreDifferences(answersBefore, await readAnswers(serverUrl, content)),
      "After the restore",
    );
    pass("a copy of the data folder brings back a changed and a deleted diagram");

    // accounts-and-settings.md, A forgotten password: in a script, and while the server runs.
    const { email } = content.member;
    // On Windows with both PowerShells, and with both kinds of console: only one in UTF-8 has Windows
    // PowerShell send a byte order mark first.
    const resets =
      system === "windows"
        ? ["powershell", "pwsh"].flatMap((powerShell) =>
            [437, 65001].map((codePage) => ({
              powerShell,
              line: [
                `[Console]::InputEncoding = [System.Text.Encoding]::GetEncoding(${codePage})`,
                readPowerShellReset(readFileSync(join(pagesFolder, accountsPage), "utf8"), email),
              ].join("\n"),
            })),
          )
        : [
            {
              powerShell: undefined,
              line: `printf '%s\\n' "$NEW_PASSWORD" | ${commands.start} reset-password --email ${email} --password-stdin`,
            },
          ];
    const signIn = (password: string, expectedStatus: number) =>
      new ApiClient(serverUrl).send("POST", "/api/auth/sign-in", expectedStatus, {
        email,
        password,
      });
    for (const { line, powerShell } of resets) {
      const newPassword = `réset-পাস-${crypto.randomUUID()}`;
      secrets.push(newPassword);
      runLine(line, folder, { NEW_PASSWORD: newPassword }, powerShell);
      await signIn(newPassword, 200);
    }
    await signIn(content.member.password, 401);
    await stopServer();
    pass("a new password is set while the server runs");

    // configuration.md, The settings file, with a path as the system writes it.
    const otherPort = 9000;
    writeFileSync(
      join(folder, "settings.toml"),
      `port = ${otherPort}\ndata_dir = '${copiedFolder}'\n`,
    );
    const otherAddress = `http://127.0.0.1:${otherPort}`;
    await startServer(`${commands.start} --config settings.toml`, otherAddress);
    requireNoDifferences(
      restoreDifferences(answersBefore, await readAnswers(otherAddress, content)),
      "With a settings file",
    );
    await checkWriting(otherAddress, content);
    await stopServer();
    pass("it takes its port and data folder from a settings file");
  } finally {
    await (server as PageServer | null)?.kill();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: { version: { type: "string" } },
  });
  const [archivePath] = positionals;
  if (archivePath === undefined || !values.version) {
    console.error("Usage: bun scripts/ci/binaries-page.ts <archive> --version <version>");
    process.exit(2);
  }
  const secrets: string[] = [];
  try {
    await followPages(archivePath, values.version, secrets);
    console.log(`The docs' commands work with ${basename(archivePath)}.`);
  } catch (error) {
    console.error(withoutSecrets(error instanceof Error ? error.message : String(error), secrets));
    process.exit(1);
  }
}
