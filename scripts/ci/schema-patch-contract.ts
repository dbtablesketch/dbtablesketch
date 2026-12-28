// The published patch format, `packages/core-protocol/schema-patch-contract.json` (AL-03.1), is made
// from the Rust core's operation types by the `patch_contract` example of `dbtablesketch-core`,
// built with its `patch-contract` feature. This script makes it afresh and fails when the committed
// file differs, or rewrites the file with `--write`.
//
//     bun scripts/ci/schema-patch-contract.ts          # check
//     bun scripts/ci/schema-patch-contract.ts --write  # write the committed file again
//
// AC: AL-03.1
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const repositoryRoot = join(import.meta.dir, "..", "..");

/** The committed file, relative to the repository root. */
export const contractFile = "packages/core-protocol/schema-patch-contract.json";

/** The command that writes the file, for messages. */
export const writeCommand = "bun scripts/ci/schema-patch-contract.ts --write";

/** What is wrong with the committed text (`null` for a missing file), or `null` when it is up to date. */
export function contractProblem(committedText: string | null, freshText: string): string | null {
  if (committedText === null) {
    return `${contractFile} is missing. Run \`${writeCommand}\` and commit the result.`;
  }
  if (committedText === freshText) {
    return null;
  }
  const committedLines = committedText.split("\n");
  const freshLines = freshText.split("\n");
  const lineCount = Math.max(committedLines.length, freshLines.length);
  const firstDifference = Array.from({ length: lineCount }).findIndex(
    (_, position) => committedLines[position] !== freshLines[position],
  );
  return `${contractFile} differs from what its Rust types make, first in line ${firstDifference + 1}. Run \`${writeCommand}\` and commit the result.`;
}

/** The contract as the core's types make it now. */
function makeContract(): string {
  const result = Bun.spawnSync(
    [
      "cargo",
      "run",
      "--quiet",
      "-p",
      "dbtablesketch-core",
      "--features",
      "patch-contract",
      "--example",
      "patch_contract",
      "--locked",
    ],
    { cwd: repositoryRoot, stderr: "inherit" },
  );
  if (result.exitCode !== 0) {
    console.error("Making the patch contract failed (cargo run --example patch_contract).");
    process.exit(1);
  }
  return result.stdout.toString();
}

if (import.meta.main) {
  const committedPath = join(repositoryRoot, contractFile);
  const freshText = makeContract();
  if (process.argv.includes("--write")) {
    writeFileSync(committedPath, freshText);
    console.log(`Wrote ${contractFile}, ${freshText.length} characters.`);
    process.exit(0);
  }
  const committedText = existsSync(committedPath) ? readFileSync(committedPath, "utf8") : null;
  const problem = contractProblem(committedText, freshText);
  if (problem !== null) {
    console.error(problem);
    process.exit(1);
  }
  console.log(`${contractFile} matches its Rust source.`);
}
