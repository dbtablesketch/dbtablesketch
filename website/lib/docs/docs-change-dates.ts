// The day each docs page last changed, for `/sitemap.xml` (#1586). A search engine that finds wrong
// days there stops believing any of them, so a page whose day is not known for sure has none.
import { spawnSync } from "node:child_process";

const wikiFolder = "docs/wiki/";

/** What a git command prints, or null when it fails, as it does outside a repository. */
function gitOutput(folder: string, gitArguments: string[]): string | null {
  const result = spawnSync("git", gitArguments, {
    cwd: folder,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return result.status === 0 ? result.stdout : null;
}

/**
 * The days (`2026-12-30`) by the page's file in docs/wiki/ (`editor/import.md`), from the newest
 * commit of each file in the checkout at `contentRoot`. Empty without the whole history: in a
 * shallow clone every file seems to come from its oldest commit.
 */
export function readDocsChangeDates(contentRoot: string): Map<string, string> {
  const changeDates = new Map<string, string>();
  const isShallow = gitOutput(contentRoot, ["rev-parse", "--is-shallow-repository"]);
  if (isShallow?.trim() !== "false") {
    return changeDates;
  }
  const history = gitOutput(contentRoot, [
    "log",
    "--format=day %cs",
    "--name-only",
    "--relative",
    "--",
    wikiFolder,
  ]);
  let day = "";
  for (const line of (history ?? "").split("\n")) {
    if (line.startsWith("day ")) {
      day = line.slice("day ".length);
    } else if (line.startsWith(wikiFolder)) {
      const file = line.slice(wikiFolder.length);
      // The newest commit comes first.
      if (!changeDates.has(file)) {
        changeDates.set(file, day);
      }
    }
  }
  return changeDates;
}
