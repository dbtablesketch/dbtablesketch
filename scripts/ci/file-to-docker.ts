// Follows From a file to Docker of docs/wiki/self-hosting/backup-and-upgrade.md with an image of
// this commit (DR-08.9):
//
//     bun scripts/ci/file-to-docker.ts <image>
//
// The server of the image is taken out and run as a file first, in a folder of its own, and filled.
// Then the page's commands copy its data into a volume and start the image on it, which has to answer
// as the file did. At last the way back: the container is stopped and the file starts again.
//
// The commands name the volume and container a real server has, so it refuses to run where these exist.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeContent, readAnswers, withoutSecrets } from "../release/release-upgrades";
import { parseVersion } from "../version";
import {
  docker,
  existingServerParts,
  findBlock,
  imageInPage,
  pagesFolder,
  requireNoDifferences,
  restoreDifferences,
  runShell,
  serverUrl,
  waitUntilHealthy,
} from "./backup-page";
import { PageServer } from "./page-server";

const startLine = "./dbtablesketch";

/** The page's three commands: list the volumes, copy the data, start the image. */
export function readMoveCommands(
  readPage: (pageName: string) => string,
  image: string,
): { listVolumes: string; copyData: string; start: string } {
  const backupPage = "backup-and-upgrade.md";
  const headings = ["Upgrade", "From a file to Docker"];
  const block = (startsWith: string) =>
    findBlock(backupPage, readPage(backupPage), { headings, startsWith });
  const start = findBlock("docker.md", readPage("docker.md"), { headings: ["Start it"] });
  if (!start.includes(imageInPage)) {
    throw new Error(`docker.md does not start ${imageInPage}.`);
  }
  return {
    listVolumes: block("docker volume ls"),
    copyData: block("docker run"),
    start: start.replaceAll(imageInPage, image),
  };
}

async function moveToDocker(image: string, secrets: string[]): Promise<void> {
  const commands = readMoveCommands(
    (pageName) => readFileSync(join(pagesFolder, pageName), "utf8"),
    image,
  );
  const folder = mkdtempSync(join(tmpdir(), "dbtablesketch my server "));
  let server: PageServer | null = null;
  const follow = (command: string) => {
    console.log(command.replace(/^/gm, "$ "));
    return runShell(command, folder);
  };
  try {
    const container = docker("create", image);
    docker("cp", `${container}:/usr/local/bin/dbtablesketch`, join(folder, "dbtablesketch"));
    docker("rm", container);

    server = await PageServer.start(startLine, folder);
    const name = docker(
      "inspect",
      "--format",
      '{{index .Config.Labels "org.opencontainers.image.version"}}',
      image,
    );
    const version = parseVersion(name);
    if (version === null) {
      throw new Error(`The image's version, "${name}", is none.`);
    }
    const content = await makeContent(serverUrl, { name, version }, secrets);
    const answersBefore = await readAnswers(serverUrl, content);
    await server.pressCtrlC();
    server = null;

    follow(commands.listVolumes);
    follow(commands.copyData);
    follow(commands.start);
    await waitUntilHealthy();
    requireNoDifferences(
      restoreDifferences(answersBefore, await readAnswers(serverUrl, content)),
      "In Docker",
    );
    console.log("ok   the image goes on with the accounts and diagrams of the file");

    docker("stop", "dbtablesketch");
    server = await PageServer.start(startLine, folder);
    requireNoDifferences(
      restoreDifferences(answersBefore, await readAnswers(serverUrl, content)),
      "Back with the file",
    );
    await server.pressCtrlC();
    server = null;
    console.log("ok   the file starts again in its folder, which is as it was");
  } finally {
    await (server as PageServer | null)?.kill();
    docker("rm", "--force", "--volumes", "dbtablesketch");
    docker("volume", "rm", "--force", "dbtablesketch-data");
    rmSync(folder, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const [image] = Bun.argv.slice(2);
  if (!image) {
    console.error("Usage: bun scripts/ci/file-to-docker.ts <image>");
    process.exit(2);
  }
  const secrets: string[] = [];
  try {
    const existingParts = existingServerParts();
    if (existingParts.length > 0) {
      throw new Error(`A server is on this machine already: ${existingParts.join(", ")}.`);
    }
    await moveToDocker(image, secrets);
  } catch (error) {
    console.error(withoutSecrets(error instanceof Error ? error.message : String(error), secrets));
    process.exit(1);
  }
}
