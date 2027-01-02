// Follows the backup page of the docs word for word (DR-08.2; docs/plans/08-releases.md, Before
// 1.0.0):
//
//     bun scripts/ci/backup-page.ts <image>   # the image of this commit, already built
//
// The commands are read out of docs/wiki/self-hosting/, so a page that loses one fails here. For
// SQLite in Docker and for PostgreSQL with Compose it starts the published release, fills it, makes
// the backup, changes a diagram and deletes another, restores, and finds the server as it was.
// Then it upgrades to the given image, which gets the published tag once the page's own pull is
// done, and follows Going back to the published release. Nothing is pushed and nobody logs in.
//
// The pages name the tag `latest`, which the first stable release brings. While there is none, the
// commands run with `beta` in its place, as the Docker page tells people to write it. That beta is
// at the address from before the repository's move until a release has been made after it.
//
// The commands name the container and volume a real server has, so it refuses to run where these
// exist. Passwords are made at run time; neither they nor a session cookie are printed.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  answerDifferences,
  ApiClient,
  checkWriting,
  type MadeContent,
  makeContent,
  missingFileProblem,
  readAnswers,
  type ServerAnswers,
  withoutSecrets,
} from "../release/release-upgrades";
import { imageName, imageNameBeforeMove, imageNameOf } from "../release/docker-tags";
import { readReleaseFileNames } from "../release/release-files";
import { parseVersion } from "../version";

export const pagesFolder = join(import.meta.dir, "..", "..", "docs", "wiki", "self-hosting");
export const imageInPage = `${imageName}:latest`;
/** What people can pull today is the first of these that is there. */
const publishedImages = [imageInPage, `${imageName}:beta`, `${imageNameBeforeMove}:beta`];
export const serverUrl = "http://127.0.0.1:8080";
const composeFileName = "compose.yaml";
const composeProject = "dbtablesketch";
const passwordInPage = "change-me";
// PostgreSQL makes its files first, and the server waits up to 30 seconds for it.
const healthyWithinMilliseconds = 90_000;
const commandTimeoutMilliseconds = 300_000;
const shownLogLines = "40";

// Reading the pages

export type CodeBlock = {
  /** The headings above it from the second level down, `["PostgreSQL", "Restore it"]`. */
  headings: string[];
  language: string;
  code: string;
};

/** Every fenced block of a page, those in a list without their indent. */
export function readCodeBlocks(markdown: string): CodeBlock[] {
  const blocks: CodeBlock[] = [];
  const headings: string[] = [];
  let openBlock: { indent: string; language: string; lines: string[] } | null = null;
  for (const line of markdown.split("\n")) {
    if (openBlock !== null) {
      if (line.trim() === "```") {
        blocks.push({
          headings: headings.filter(Boolean),
          language: openBlock.language,
          code: openBlock.lines.join("\n"),
        });
        openBlock = null;
      } else {
        const { indent } = openBlock;
        openBlock.lines.push(line.startsWith(indent) ? line.slice(indent.length) : line);
      }
      continue;
    }
    const fence = /^(\s*)```(\w*)\s*$/.exec(line);
    const heading = /^(#{2,6}) (.+)$/.exec(line);
    if (fence) {
      openBlock = { indent: fence[1] ?? "", language: fence[2] ?? "", lines: [] };
    } else if (heading) {
      const depth = (heading[1] ?? "").length - 2;
      headings.length = Math.min(headings.length, depth);
      headings[depth] = (heading[2] ?? "").trim();
    }
  }
  return blocks;
}

/** The one block under a heading, or an error that names what the page lacks. */
export function findBlock(
  pageName: string,
  markdown: string,
  {
    headings,
    language = "sh",
    startsWith = "",
  }: { headings: string[]; language?: string; startsWith?: string },
): string {
  const place = headings.join(" > ");
  const blocks = readCodeBlocks(markdown).filter(
    (block) =>
      block.headings.join(" > ") === place &&
      block.language === language &&
      block.code.startsWith(startsWith),
  );
  const [block] = blocks;
  if (block === undefined || blocks.length > 1) {
    const kind = `\`${language}\` blocks${startsWith === "" ? "" : ` that start with \`${startsWith}\``}`;
    throw new Error(`${pageName} has ${blocks.length} ${kind} under "${place}", not 1.`);
  }
  return block.code;
}

/** What the pages tell a person with one kind of database to run. */
export type DatabaseCommands = {
  start: string;
  backUp: string;
  restore: string;
  upgrade: string;
  goBack: string;
};

export type PageCommands = {
  sqlite: DatabaseCommands;
  postgresql: DatabaseCommands;
  composeFile: string;
};

export function readPageCommands(readPage: (pageName: string) => string): PageCommands {
  const backupPage = "backup-and-upgrade.md";
  const block = (pageName: string, place: Parameters<typeof findBlock>[2]) =>
    findBlock(pageName, readPage(pageName), place);
  const upgradeHeadings = ["Upgrade"];
  const goingBackHeadings = ["Upgrade", "Going back"];
  return {
    sqlite: {
      start: block("docker.md", { headings: ["Start it"] }),
      backUp: block(backupPage, { headings: ["SQLite in Docker"] }),
      restore: block(backupPage, { headings: ["SQLite in Docker", "Restore it"] }),
      upgrade: block(backupPage, { headings: upgradeHeadings, startsWith: "docker pull" }),
      goBack: block(backupPage, { headings: goingBackHeadings, startsWith: "docker rm" }),
    },
    postgresql: {
      start: block("docker.md", { headings: ["Use Compose"] }),
      backUp: block(backupPage, { headings: ["PostgreSQL"] }),
      restore: block(backupPage, { headings: ["PostgreSQL", "Restore it"] }),
      upgrade: block(backupPage, { headings: upgradeHeadings, startsWith: "docker compose" }),
      goBack: block(backupPage, { headings: goingBackHeadings, startsWith: "docker compose" }),
    },
    composeFile: block("database.md", {
      headings: ["PostgreSQL", "With Compose"],
      language: "yaml",
    }),
  };
}

/** The upgrade's commands up to its pull, and those after it. */
export function splitAfterPull(commands: string): { pull: string; replace: string } {
  const lines = commands.split("\n");
  const pullIndex = lines.findIndex((line) => /^docker (compose )?pull\b/.test(line));
  if (pullIndex < 0 || pullIndex === lines.length - 1) {
    throw new Error("The upgrade's commands do not pull the image and then replace the server.");
  }
  return {
    pull: lines.slice(0, pullIndex + 1).join("\n"),
    replace: lines.slice(pullIndex + 1).join("\n"),
  };
}

/** The text with the server's image at a version, as the page tells the reader to write it. */
export function withImageVersion(text: string, version: string): string {
  const names = [imageName, imageNameBeforeMove].map((name) => name.replaceAll(".", "\\."));
  const imageWithTag = new RegExp(`(?:${names.join("|")}):[\\w.-]+`, "g");
  if (!imageWithTag.test(text)) {
    throw new Error(`No image ${imageName} to name the version of.`);
  }
  return text.replace(imageWithTag, `${imageNameOf(version)}:${version}`);
}

/** The pages' commands with the published image in place of `latest`; versions stay as they are. */
export function withPublishedImage(pageCommands: PageCommands, image: string): PageCommands {
  const replaceTag = (text: string) =>
    text.replace(new RegExp(`${imageInPage.replaceAll(".", "\\.")}(?![\\w.-])`, "g"), image);
  const replaceInCommands = (commands: DatabaseCommands): DatabaseCommands => ({
    start: replaceTag(commands.start),
    backUp: replaceTag(commands.backUp),
    restore: replaceTag(commands.restore),
    upgrade: replaceTag(commands.upgrade),
    goBack: replaceTag(commands.goBack),
  });
  return {
    sqlite: replaceInCommands(pageCommands.sqlite),
    postgresql: replaceInCommands(pageCommands.postgresql),
    composeFile: replaceTag(pageCommands.composeFile),
  };
}

/**
 * Whether a failed pull says that the registry has no such image, and not that it did not answer.
 * GitHub's registry says "denied" for an image nobody has published yet, as for a private one.
 */
export function isMissingImage(pullError: string): boolean {
  return /manifest unknown|not found|\bdenied\b/i.test(pullError);
}

/** How a restored server differs from the one that was backed up, also by what it has too much. */
export function restoreDifferences(before: ServerAnswers, after: ServerAnswers): string[] {
  const lost = answerDifferences(before, after);
  const added = answerDifferences(after, before)
    .filter((problem) => !lost.includes(problem))
    .map((problem) => problem.replace(/: gone$/, ": was not there"));
  return [...lost, ...added];
}

// Running the commands

/** Runs commands as a person pastes them, in the folder; gives what they wrote to the output. */
export function runShell(commands: string, folder: string): string {
  const result = Bun.spawnSync(["bash", "-euo", "pipefail", "-c", commands], {
    cwd: folder,
    stdout: "pipe",
    stderr: "pipe",
    timeout: commandTimeoutMilliseconds,
  });
  if (!result.success) {
    throw new Error(
      `These commands ended with ${result.exitCode ?? result.signalCode}:\n${commands}\n${result.stderr.toString().trim()}`,
    );
  }
  return result.stdout.toString().trim();
}

export function docker(...dockerArguments: string[]): string {
  const result = Bun.spawnSync(["docker", ...dockerArguments], { stdout: "pipe", stderr: "pipe" });
  if (!result.success) {
    throw new Error(`docker ${dockerArguments[0]} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout.toString().trim();
}

/** Pulls an image; gives why it failed, or null. */
function pullImage(image: string): string | null {
  const pull = Bun.spawnSync(["docker", "pull", "--quiet", image], {
    stdout: "pipe",
    stderr: "pipe",
  });
  return pull.success ? null : pull.stderr.toString().trim();
}

/** The first published image that is there; an error that says more than "missing" ends it. */
export function findPublishedImage(pull: (image: string) => string | null = pullImage): string {
  for (const image of publishedImages) {
    const pullError = pull(image);
    if (pullError === null) {
      return image;
    }
    if (!isMissingImage(pullError)) {
      throw new Error(`docker pull ${image} failed: ${pullError}`);
    }
  }
  throw new Error(`No published image is there: ${publishedImages.join(", ")}.`);
}

/** The version and the commit an image or a container was built from. */
function readBuild(imageOrContainer: string): { version: string; revision: string } {
  const labels = JSON.parse(
    docker("inspect", "--format", "{{json .Config.Labels}}", imageOrContainer),
  ) as Record<string, string>;
  return {
    version: labels["org.opencontainers.image.version"] ?? "",
    revision: labels["org.opencontainers.image.revision"] ?? "",
  };
}

export async function waitUntilHealthy(): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < healthyWithinMilliseconds) {
    const response = await fetch(`${serverUrl}/api/health`, {
      signal: AbortSignal.timeout(2_000),
    }).catch(() => null);
    if (response?.status === 200) {
      return;
    }
    await Bun.sleep(250);
  }
  throw new Error(`The server is not healthy within ${healthyWithinMilliseconds / 1000} seconds.`);
}

/** Changes one diagram and deletes the other, the one with a version and a share link. */
export async function damageServer(content: MadeContent): Promise<void> {
  const [changedId = "", deletedId = ""] = content.diagramIds;
  const adminClient = new ApiClient(serverUrl, content.admin.sessionCookie);
  const stored = await adminClient.read<{ revision: number; document: Record<string, unknown> }>(
    `/api/diagrams/${changedId}`,
  );
  await adminClient.send(
    "PUT",
    `/api/diagrams/${changedId}?base_revision=${stored.revision}`,
    200,
    {
      ...stored.document,
      description: "Changed after the backup.",
    },
  );
  await adminClient.send("DELETE", `/api/diagrams/${deletedId}`, 204);
  await adminClient.send("GET", `/api/diagrams/${deletedId}`, 404);
}

export function requireNoDifferences(differences: string[], occasion: string): void {
  if (differences.length > 0) {
    throw new Error(`${occasion} the server is not as it was: ${differences.join("; ")}.`);
  }
}

/** What differs between a server on SQLite and one on PostgreSQL with Compose. */
type ServerSetup = {
  label: string;
  commands: DatabaseCommands;
  /** What the server's folder has before the first command. */
  composeFile: string | null;
  findContainer: (folder: string) => string;
  removeAll: (folder: string) => void;
};

function serverSetups(pageCommands: PageCommands): ServerSetup[] {
  return [
    {
      label: "SQLite in Docker",
      commands: pageCommands.sqlite,
      composeFile: null,
      findContainer: () => "dbtablesketch",
      removeAll: () => {
        docker("rm", "--force", "--volumes", "dbtablesketch");
        docker("volume", "rm", "--force", "dbtablesketch-data");
      },
    },
    {
      label: "PostgreSQL with Compose",
      commands: pageCommands.postgresql,
      composeFile: pageCommands.composeFile,
      findContainer: (folder) => runShell("docker compose ps --all --quiet dbtablesketch", folder),
      removeAll: (folder) => {
        runShell("docker compose down --volumes", folder);
      },
    },
  ];
}

/** Follows the pages for one database; throws on the first problem, without a secret in it. */
async function followPage(
  setup: ServerSetup,
  builtImage: string,
  publishedImage: string,
): Promise<void> {
  const { commands, label } = setup;
  const startedAt = Date.now();
  const folder = mkdtempSync(join(tmpdir(), "dbtablesketch-backup-page-"));
  const composePath = join(folder, composeFileName);
  const secrets: string[] = [];

  const follow = (occasion: string, text: string) => {
    console.log(`\n${label}, ${occasion}:`);
    console.log(text.replace(/^/gm, "$ "));
    runShell(text, folder);
  };
  const requireRunning = async (expected: { version: string; revision: string }) => {
    await waitUntilHealthy();
    const running = readBuild(setup.findContainer(folder));
    if (running.version !== expected.version || running.revision !== expected.revision) {
      throw new Error(
        `The server that runs is ${running.version} (${running.revision}), not ${expected.version} (${expected.revision}).`,
      );
    }
  };

  try {
    if (setup.composeFile !== null) {
      const databasePassword = crypto.randomUUID();
      secrets.push(databasePassword);
      writeFileSync(composePath, setup.composeFile.replaceAll(passwordInPage, databasePassword));
    }
    // The tag may still be on the built image, from the database before.
    docker("pull", "--quiet", publishedImage);
    const published = readBuild(publishedImage);
    const built = readBuild(builtImage);
    const version = parseVersion(published.version);
    if (version === null) {
      throw new Error(`The published image's version, "${published.version}", is none.`);
    }
    const fileProblem = missingFileProblem([published.version], readReleaseFileNames());
    if (fileProblem !== null) {
      throw new Error(fileProblem);
    }

    follow("start it", commands.start);
    await requireRunning(published);
    const content = await makeContent(serverUrl, { name: published.version, version }, secrets);
    const answersBefore = await readAnswers(serverUrl, content);

    follow("back up", commands.backUp);
    await waitUntilHealthy();
    await damageServer(content);
    follow("restore", commands.restore);
    await requireRunning(published);
    requireNoDifferences(
      restoreDifferences(answersBefore, await readAnswers(serverUrl, content)),
      "After the restore",
    );
    console.log(`ok   ${label}: the changed and the deleted diagram are back after the restore`);

    follow("back up before the upgrade", commands.backUp);
    await waitUntilHealthy();
    const { pull, replace } = splitAfterPull(commands.upgrade);
    follow("upgrade, get the new image", pull);
    // As if this commit were the newest release.
    docker("tag", builtImage, publishedImage);
    follow("upgrade, replace the server", replace);
    await requireRunning(built);
    requireNoDifferences(
      answerDifferences(answersBefore, await readAnswers(serverUrl, content)),
      "After the upgrade",
    );
    // Something the way back has to undo.
    await checkWriting(serverUrl, content);
    console.log(`ok   ${label}: upgraded from ${published.version} to the image of this commit`);

    if (setup.composeFile !== null) {
      writeFileSync(
        composePath,
        withImageVersion(readFileSync(composePath, "utf8"), published.version),
      );
      console.log(
        `\n${label}: ${composeFileName} names ${imageNameOf(published.version)}:${published.version}`,
      );
    }
    follow(
      "going back",
      setup.composeFile === null
        ? withImageVersion(commands.goBack, published.version)
        : commands.goBack,
    );
    follow("going back, restore", commands.restore);
    await requireRunning(published);
    requireNoDifferences(
      restoreDifferences(answersBefore, await readAnswers(serverUrl, content)),
      "After going back",
    );
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(
      `ok   ${label}: back on ${published.version}, ${Object.keys(answersBefore).length} answers as before the upgrade, in ${seconds} s altogether`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // eslint-disable-next-line preserve-caught-error -- the cause would still hold the secrets
    throw new Error(
      withoutSecrets(`FAIL ${label}: ${message}\n${lastLogLines(setup, folder)}`, secrets),
    );
  } finally {
    try {
      setup.removeAll(folder);
    } catch (error) {
      // Not thrown, since it would hide the problem the check had.
      console.error(withoutSecrets(`Not everything was removed: ${String(error)}`, secrets));
    }
    rmSync(folder, { recursive: true, force: true });
  }
}

function lastLogLines(setup: ServerSetup, folder: string): string {
  try {
    const result = Bun.spawnSync(
      ["docker", "logs", "--tail", shownLogLines, setup.findContainer(folder)],
      { stdout: "pipe", stderr: "pipe" },
    );
    return `Last log lines of the server:\n${result.stdout.toString()}${result.stderr.toString()}`;
  } catch {
    return "The server has no log.";
  }
}

/** The names a real server on this machine would have too, which the commands would replace. */
export function existingServerParts(): string[] {
  const composeFilter = `label=com.docker.compose.project=${composeProject}`;
  const lines = [
    docker("ps", "--all", "--filter", "name=^dbtablesketch$", "--format", "container {{.Names}}"),
    docker("ps", "--all", "--filter", composeFilter, "--format", "container {{.Names}}"),
    docker("volume", "ls", "--filter", "name=^dbtablesketch-data$", "--format", "volume {{.Name}}"),
    docker("volume", "ls", "--filter", composeFilter, "--format", "volume {{.Name}}"),
  ];
  return [...new Set(lines.flatMap((text) => text.split("\n")).filter(Boolean))];
}

if (import.meta.main) {
  const [builtImage] = Bun.argv.slice(2);
  if (!builtImage) {
    console.error("Usage: bun scripts/ci/backup-page.ts <image>");
    process.exit(2);
  }
  try {
    const pageCommands = readPageCommands((pageName) =>
      readFileSync(join(pagesFolder, pageName), "utf8"),
    );
    const existingParts = existingServerParts();
    if (existingParts.length > 0) {
      throw new Error(
        `A server is on this machine, which the page's commands would replace: ${existingParts.join(", ")}.`,
      );
    }
    const publishedImage = findPublishedImage();
    console.log(`The published release is ${publishedImage}.`);
    for (const setup of serverSetups(withPublishedImage(pageCommands, publishedImage))) {
      await followPage(setup, builtImage, publishedImage);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
