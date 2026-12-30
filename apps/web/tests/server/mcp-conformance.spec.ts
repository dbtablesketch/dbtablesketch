// The official conformance suite of the protocol against `/mcp` of the real binary, in each revision the
// server speaks (MC-01.3). Every scenario of the revision runs. What the server fails for a reason stands
// in scripts/ci/mcp-conformance-left-out.json. Anything else that fails, an entry that passes and a name
// the suite does not have fail the test, so a new version of the suite is looked at.
import { execFile } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { admin, setUpThroughApi } from "./account-steps";
import { makePersonalTokenThroughApi } from "./api-token-steps";
import { startTokenProxy } from "./mcp-token-proxy";
import { expect, test } from "./server-fixture";

/** A scenario the server fails, or with `check` one check of it, and why. */
type LeftOut = { scenario: string; check?: string; revisions: string[]; reason: string };

type SuiteCheck = { id: string; status: string; errorMessage?: string; details?: unknown };

const revisions = ["2026-07-28", "2025-11-25", "2025-06-18"];

const suiteProgram = fileURLToPath(
  new URL("../../node_modules/@modelcontextprotocol/conformance/dist/index.js", import.meta.url),
);

const leftOut = JSON.parse(
  readFileSync(
    new URL("../../../../scripts/ci/mcp-conformance-left-out.json", import.meta.url),
    "utf8",
  ),
) as LeftOut[];

const nameOf = ({ scenario, check }: LeftOut) =>
  check === undefined ? scenario : `${scenario}:${check}`;

/** Runs the suite's program and answers its exit code and all it wrote. */
function runSuite(suiteArguments: string[]): Promise<{ exitCode: number; output: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [suiteProgram, ...suiteArguments],
      { maxBuffer: 64 * 1024 * 1024 },
      (error, standardOutput, errorOutput) => {
        const exitCode = error === null ? 0 : error.code;
        if (typeof exitCode !== "number") {
          reject(error ?? new Error("the suite has no exit code"));
          return;
        }
        resolve({ exitCode, output: `${standardOutput}\n${errorOutput}` });
      },
    );
  });
}

/** The scenarios the suite has for servers of this revision. */
async function scenariosOf(revision: string): Promise<string[]> {
  const { output } = await runSuite(["list", "--server", "--spec-version", revision]);
  return [...output.matchAll(/^ {2}- (\S+)/gm)].map(([, scenario]) => scenario!);
}

/** The checks of each scenario, from the folders `server-<scenario>-<time>` the suite wrote. */
function readChecks(resultsFolder: string, scenarios: string[]): Map<string, SuiteCheck[]> {
  const folders = readdirSync(resultsFolder);
  return new Map(
    scenarios.map((scenario) => {
      const beginning = `server-${scenario}-`;
      const folder = folders.find(
        (name) => name.startsWith(beginning) && /^\d{4}-/.test(name.slice(beginning.length)),
      );
      expect(folder, `the results of ${scenario}`).toBeDefined();
      const checks = readFileSync(join(resultsFolder, folder!, "checks.json"), "utf8");
      return [scenario, JSON.parse(checks) as SuiteCheck[]];
    }),
  );
}

// With a public URL a request that names another host as its own is refused, as the suite asks.
test.use({ hasPublicUrl: true });

for (const revision of revisions) {
  test(`MC-01.3 the conformance suite passes in ${revision}, but for what is left out with a reason`, async ({
    request,
    server,
  }, testInfo) => {
    test.setTimeout(180_000);
    const leftOutHere = leftOut.filter((entry) => entry.revisions.includes(revision));
    const scenarios = await scenariosOf(revision);
    expect(scenarios).toContain("tools-list");
    const unknownScenarios = leftOutHere.filter(({ scenario }) => !scenarios.includes(scenario));
    expect(unknownScenarios.map(nameOf), "left out, but not in the suite").toEqual([]);

    await setUpThroughApi(request);
    const tokenText = await makePersonalTokenThroughApi(
      request,
      "Conformance suite",
      admin.password,
      "read_write",
    );
    const resultsFolder = testInfo.outputPath("conformance");
    mkdirSync(resultsFolder, { recursive: true });
    // The suite reads YAML, which JSON is too.
    const expectedFailuresFile = testInfo.outputPath("expected-failures.yaml");
    writeFileSync(expectedFailuresFile, JSON.stringify({ server: leftOutHere.map(nameOf) }));

    // The suite has no option for a token.
    const proxy = await startTokenProxy(server.origin, tokenText);
    let run: { exitCode: number; output: string };
    try {
      run = await runSuite([
        "server",
        ...["--url", `${proxy.origin}/mcp`],
        ...["--suite", "all"],
        ...["--spec-version", revision],
        ...["--expected-failures", expectedFailuresFile],
        ...["--output-dir", resultsFolder],
      ]);
    } finally {
      await proxy.close();
    }
    await testInfo.attach("conformance output", { body: run.output, contentType: "text/plain" });

    const checksOf = readChecks(resultsFolder, scenarios);
    const unknownChecks = leftOutHere.filter(
      ({ scenario, check }) =>
        check !== undefined && !checksOf.get(scenario)!.some(({ id }) => id === check),
    );
    expect.soft(unknownChecks.map(nameOf), "left out, but no check of the suite").toEqual([]);
    // Each answer has the form of the revision, also in a scenario that is left out.
    const wrongForms = [...checksOf].flatMap(([scenario, checks]) =>
      checks
        .filter(({ id, status }) => id === "wire-schema-valid" && status === "FAILURE")
        .map(({ errorMessage, details }) => ({ scenario, errorMessage, details })),
    );
    expect.soft(wrongForms, "answers of another form").toEqual([]);
    const failedChecks = [...checksOf].flatMap(([scenario, checks]) =>
      checks
        .filter(({ status }) => status === "FAILURE" || status === "WARNING")
        .map(({ id, errorMessage }) => `${scenario}:${id} ${errorMessage ?? ""}`),
    );
    const verdict = run.output.slice(run.output.lastIndexOf("=== SUMMARY ==="));
    expect(run.exitCode, `${verdict}\n${failedChecks.join("\n")}`).toBe(0);
  });
}
