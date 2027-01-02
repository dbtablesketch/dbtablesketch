// Each error code that a tool of `/mcp` lists (`crates/dbtablesketch-server/mcp/tools.json`) was answered
// to some Rust test (MC-07.4): a code nobody ever gets is a promise nobody has tried. The other way
// round, a code that is not listed, fails the test that gets it. The tests write the tools they see in
// a list and the codes they get to the file `DBTABLESKETCH_MCP_CODE_RECORD` names
// (`tests/common/mcp_answers.rs`). A tool that no list had is not built yet, and
// `tests/mcp_tool_list.rs` says which those are.
//
//     bun scripts/ci/mcp-codes-met.ts <the file>
//
// AC: MC-07.4
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Where the tools are described, relative to the repository root. */
export const toolsFile = "crates/dbtablesketch-server/mcp/tools.json";

export interface DescribedTools {
  tools: { name: string; errorCodes: string[] }[];
}

/**
 * The listed codes that no line of the tests' record has, as the tests write them:
 * `get_schema not_found`. Throws when the record has no tool at all, since the tests then wrote nothing.
 */
export function toolCodesNeverMet(described: DescribedTools, record: string): string[] {
  const metLines = new Set(record.split("\n"));
  const offeredTools = described.tools.filter(({ name }) => metLines.has(`tools/list ${name}`));
  if (offeredTools.length === 0) {
    throw new Error("The tests wrote down no tool.");
  }
  return offeredTools
    .flatMap(({ name, errorCodes }) => errorCodes.map((code) => `${name} ${code}`))
    .filter((line) => !metLines.has(line));
}

if (import.meta.main) {
  const recordFile = process.argv[2];
  if (!recordFile) {
    console.error("Usage: bun scripts/ci/mcp-codes-met.ts <the file the tests wrote>");
    process.exit(1);
  }
  const repositoryRoot = join(import.meta.dir, "..", "..");
  const described = JSON.parse(
    readFileSync(join(repositoryRoot, toolsFile), "utf8"),
  ) as DescribedTools;
  const neverMet = toolCodesNeverMet(described, readFileSync(recordFile, "utf8"));
  if (neverMet.length > 0) {
    console.error(`No test ever got these codes of ${toolsFile}:\n${neverMet.join("\n")}`);
    process.exit(1);
  }
  console.log("The tests got each code that the tools they saw list.");
}
