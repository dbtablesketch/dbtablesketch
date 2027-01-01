// What is tested on which database (DR-08.7): docs/plans/engine-coverage.md has a row for each feature
// that depends on the database of a diagram and a column for each of the five. Its test checks every
// cell on every pull request.
//
//     bun scripts/engine-coverage.ts   # the number of cells by kind, and problems
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const engineNames = ["PostgreSQL", "MySQL", "MariaDB", "SQLite", "SQL Server"];

/** The short beginnings of the paths in the tables, as the document explains them. */
const pathBeginnings: Record<string, string> = {
  "core/": "apps/web/src/lib/core/ts-core/",
  "app/": "apps/web/src/lib/",
  "e2e/": "apps/web/tests/e2e/",
  "rust/": "crates/dbtablesketch-core/",
  "server/": "crates/dbtablesketch-server/tests/",
};

export type EngineCoverageRow = { feature: string; line: number; cells: string[] };

export type CellKind = "tested" | "notThere" | "missing";

const repositoryFolder = join(import.meta.dir, "..");

/** The cells of a table's line, without the empty ones outside of its first and last `|`. */
function cellsOf(line: string): string[] {
  return line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** The rows of every table of the document, without the heads. */
export function readEngineCoverage(documentText: string): EngineCoverageRow[] {
  return documentText.split("\n").flatMap((line, position) => {
    if (!line.startsWith("|") || /^\|[\s|:-]+$/.test(line)) {
      return [];
    }
    const [feature = "", ...cells] = cellsOf(line);
    return feature === "Feature" ? [] : [{ feature, line: position + 1, cells }];
  });
}

/** The heads of the tables, each the names of its columns. */
function tableHeads(documentText: string): string[][] {
  return documentText
    .split("\n")
    .filter((line) => /^\|\s*Feature\s*\|/.test(line))
    .map((line) => cellsOf(line).slice(1));
}

/** The test files a cell names, from the root of the repository. */
export function testFilesOf(cell: string): string[] {
  return [...cell.matchAll(/`([^`]+)`/g)].map(([, path = ""]) => {
    const beginning = Object.entries(pathBeginnings).find(([short]) => path.startsWith(short));
    return beginning ? beginning[1] + path.slice(beginning[0].length) : path;
  });
}

/** What a cell says, or null when it is none of the three. */
export function kindOfCell(cell: string): CellKind | null {
  if (/^none yet \(part \d+\)$/.test(cell)) {
    return "missing";
  }
  if (/^no: \S/.test(cell)) {
    return "notThere";
  }
  return /^`[^`]+`(, `[^`]+`)*$/.test(cell) ? "tested" : null;
}

const testFilePattern = /\.(test|spec)\.ts$|_tests\.rs$|\/tests\/[^/]+\.rs$/;

/** What is wrong with the tables, one line for each problem. */
export function engineCoverageProblems(
  documentText: string,
  hasFile: (path: string) => boolean,
  { allowsMissing }: { allowsMissing: boolean },
): string[] {
  const problems: string[] = [];
  const heads = tableHeads(documentText);
  if (heads.length === 0) {
    problems.push("There is no table");
  }
  for (const head of heads) {
    if (head.join() !== engineNames.join()) {
      problems.push(`A table has the columns ${head.join(", ")}, not ${engineNames.join(", ")}`);
    }
  }
  const listedFeatures = new Set<string>();
  for (const { feature, line, cells } of readEngineCoverage(documentText)) {
    const where = `Line ${line}, ${feature || "a row without a name"}`;
    if (listedFeatures.has(feature)) {
      problems.push(`${where}: the feature is in the tables more than once`);
    }
    listedFeatures.add(feature);
    if (cells.length !== engineNames.length) {
      problems.push(`${where}: has ${cells.length} cells, not ${engineNames.length}`);
      continue;
    }
    for (const [position, cell] of cells.entries()) {
      const place = `${where}, ${engineNames[position]}`;
      const kind = kindOfCell(cell);
      if (cell === "") {
        problems.push(`${place}: is empty`);
      } else if (kind === null) {
        problems.push(
          `${place}: names no test files, no reason after "no:" and no "none yet (part N)"`,
        );
      } else if (kind === "missing" && !allowsMissing) {
        problems.push(`${place}: has no test yet`);
      } else if (kind === "tested") {
        for (const path of testFilesOf(cell)) {
          if (!testFilePattern.test(path)) {
            problems.push(`${place}: ${path} is no test file`);
          } else if (!hasFile(path)) {
            problems.push(`${place}: ${path} does not exist`);
          }
        }
      }
    }
  }
  return problems;
}

/** The document of this checkout, and whether it has a file. */
export function readEngineCoverageFile() {
  return {
    documentText: readFileSync(join(repositoryFolder, "docs/plans/engine-coverage.md"), "utf8"),
    hasFile: (path: string) => existsSync(join(repositoryFolder, path)),
  };
}

if (import.meta.main) {
  const { documentText, hasFile } = readEngineCoverageFile();
  const counts: Record<CellKind, number> = { tested: 0, notThere: 0, missing: 0 };
  for (const cell of readEngineCoverage(documentText).flatMap(({ cells }) => cells)) {
    const kind = kindOfCell(cell);
    if (kind) {
      counts[kind] += 1;
    }
  }
  console.log(
    `${counts.tested} cells with tests, ${counts.notThere} that do not apply, ${counts.missing} without a test yet`,
  );
  const problems = engineCoverageProblems(documentText, hasFile, { allowsMissing: false });
  for (const problem of problems) {
    console.error(problem);
  }
  process.exitCode = problems.length > 0 ? 1 : 0;
}
