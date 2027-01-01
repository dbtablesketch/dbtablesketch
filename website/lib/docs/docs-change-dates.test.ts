import { afterEach, beforeEach, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readDocsChangeDates } from "./docs-change-dates";

let temporaryFolder = "";
let repositoryFolder = "";

function git(folder: string, day: string, ...gitArguments: string[]): void {
  const identity = ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.com"];
  const result = spawnSync("git", [...identity, ...gitArguments], {
    cwd: folder,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_DATE: `${day}T12:00:00Z`,
      GIT_COMMITTER_DATE: `${day}T12:00:00Z`,
    },
  });
  if (result.status !== 0) {
    throw new Error(result.stderr);
  }
}

function commitPages(day: string, pages: Record<string, string>): void {
  for (const [file, text] of Object.entries(pages)) {
    writeFileSync(join(repositoryFolder, "docs", "wiki", file), text);
  }
  git(repositoryFolder, day, "add", ".");
  git(repositoryFolder, day, "commit", "--quiet", "-m", `docs of ${day}`);
}

beforeEach(() => {
  temporaryFolder = mkdtempSync(join(tmpdir(), "docs-change-dates-"));
  repositoryFolder = join(temporaryFolder, "repository");
  mkdirSync(join(repositoryFolder, "docs", "wiki", "editor"), { recursive: true });
  git(repositoryFolder, "2026-12-01", "init", "--quiet");
  commitPages("2026-12-01", { "index.md": "Start", "editor/import.md": "Import" });
  commitPages("2026-12-30", { "editor/import.md": "Import SQL" });
});

afterEach(() => {
  rmSync(temporaryFolder, { recursive: true, force: true });
});

test("each docs page has the day of its newest commit", () => {
  expect(readDocsChangeDates(repositoryFolder)).toEqual(
    new Map([
      ["editor/import.md", "2026-12-30"],
      ["index.md", "2026-12-01"],
    ]),
  );
});

test("without the whole history, or without a repository, no page has a day", () => {
  const shallowFolder = join(temporaryFolder, "shallow");
  const source = `file://${repositoryFolder}`;
  git(temporaryFolder, "2026-12-30", "clone", "--quiet", "--depth", "1", source, shallowFolder);
  expect(readDocsChangeDates(shallowFolder).size).toBe(0);
  expect(readDocsChangeDates(temporaryFolder).size).toBe(0);
});
