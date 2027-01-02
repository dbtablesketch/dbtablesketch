// What the checks of a server's file read out of the docs, and the specs that skip themselves on a
// published server (DR-08.9).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { releaseTargets } from "../release/release-assets";
import {
  checkProblem,
  readDownloadCommands,
  readPowerShellReset,
  targetOfArchive,
} from "./binaries-page";
import { readMoveCommands } from "./file-to-docker";
import { environmentWithoutSettings, programOfLine } from "./page-server";

const repositoryFolder = join(import.meta.dir, "..", "..");
const readPage = (pageName: string) =>
  readFileSync(join(repositoryFolder, "docs", "wiki", "self-hosting", pageName), "utf8");

describe("the docs of a server without Docker", () => {
  const markdown = readPage("binaries.md");

  test("DR-08.9 every system has its commands, for the file that was downloaded", () => {
    const macArchive = "dbtablesketch-2.0.0-aarch64-apple-darwin.tar.gz";
    expect(readDownloadCommands(markdown, "macos", macArchive)).toEqual({
      check: "shasum -a 256 -c SHA256SUMS --ignore-missing",
      unpack: `tar -xzf ${macArchive}`,
      start: "./dbtablesketch",
    });
    const windowsArchive = "dbtablesketch-2.0.0-x86_64-pc-windows-msvc.zip";
    expect(readDownloadCommands(markdown, "windows", windowsArchive)).toEqual({
      check: `(Get-FileHash .\\${windowsArchive}).Hash`,
      unpack: `tar -xf ${windowsArchive}`,
      start: ".\\dbtablesketch.exe",
    });
    expect(readDownloadCommands(markdown, "linux", macArchive).check).toStartWith("sha256sum -c");
  });

  test("DR-08.9 the page names every file of a release", () => {
    for (const { target, archiveFormat } of releaseTargets) {
      expect(markdown).toContain(`\`${target}.${archiveFormat}\``);
      expect(targetOfArchive(`dbtablesketch-1.0.0-${target}.${archiveFormat}`).target).toBe(target);
    }
    expect(() => targetOfArchive("release-manifest.json")).toThrow("no archive");
  });

  test("DR-08.9 a new password in a PowerShell script is sent with every letter it has", () => {
    const page = readPage("accounts-and-settings.md");
    expect(readPowerShellReset(page, "member@example.com").split("\n")).toEqual([
      "$OutputEncoding = [System.Text.UTF8Encoding]::new($false)",
      "$env:NEW_PASSWORD | .\\dbtablesketch.exe reset-password --email member@example.com --password-stdin",
    ]);
    expect(() => readPowerShellReset(page.replace("$newPassword |", "$other |"), "a@b.c")).toThrow(
      "does not send",
    );
  });

  test("DR-08.9 a check that does not name the file as whole is a problem", () => {
    expect(checkProblem("linux", "a.tar.gz: OK\n", "a.tar.gz", "ab")).toBeNull();
    expect(checkProblem("macos", "a.tar.gz: FAILED\n", "a.tar.gz", "ab")).toContain("FAILED");
    expect(checkProblem("windows", "AB\n", "a.zip", "ab")).toBeNull();
    expect(checkProblem("windows", "AC\n", "a.zip", "ab")).toContain("AC");
  });

  test("DR-08.9 a line that starts the server is taken apart, and no other", () => {
    expect(programOfLine("./dbtablesketch --config settings.toml")).toEqual({
      fileName: "dbtablesketch",
      programArguments: ["--config", "settings.toml"],
    });
    expect(programOfLine(".\\dbtablesketch.exe").fileName).toBe("dbtablesketch.exe");
    expect(() => programOfLine("docker run dbtablesketch")).toThrow("does not start");
  });

  test("DR-08.9 the server gets none of the job's own settings", () => {
    expect(environmentWithoutSettings({ PATH: "/bin", DBTABLESKETCH_PORT: "1" })).toEqual({
      PATH: "/bin",
    });
  });

  test("DR-08.9 the way to Docker copies the data and starts the image that was built", () => {
    const commands = readMoveCommands(readPage, "dbtablesketch:check");
    expect(commands.listVolumes).toBe("docker volume ls");
    expect(commands.copyData).toContain('-v "$PWD/data":/old');
    expect(commands.start).toEndWith("dbtablesketch:check");
  });
});

describe("the server's specs", () => {
  const specFolder = join(repositoryFolder, "apps", "web", "tests", "server");

  test("DR-08.9 each opens the design preview with the step that skips it on a published server", () => {
    const filesWithAddress = readdirSync(specFolder)
      .filter((fileName) => fileName.endsWith(".ts"))
      .filter((fileName) =>
        readFileSync(join(specFolder, fileName), "utf8").includes("/draw/d/online-shop"),
      );
    expect(filesWithAddress).toEqual(["design-preview-steps.ts"]);
  });
});
