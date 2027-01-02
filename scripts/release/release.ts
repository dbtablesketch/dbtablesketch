// The command line the release workflows call (docs/plans/08-releases.md, Workflows).
//
//     bun scripts/release/release.ts readiness                     (GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA)
//     bun scripts/release/release.ts finished-features
//     bun scripts/release/release.ts ci-run                        (GITHUB_TOKEN, GITHUB_REPOSITORY, COMMIT_SHA, COMMIT_BRANCH)
//     bun scripts/release/release.ts tested-systems <ci-run-id>    (GITHUB_TOKEN, GITHUB_REPOSITORY)
//     bun scripts/release/release.ts tested-platforms              (GITHUB_TOKEN, GITHUB_REPOSITORY, COMMIT_SHA, COMMIT_BRANCH)
//     bun scripts/release/release.ts release-number
//     bun scripts/release/release.ts release-body <version>
//     bun scripts/release/release.ts release-description <version>
//     bun scripts/release/release.ts release-pull-request <version>
//     bun scripts/release/release.ts publish-trigger              (GITHUB_EVENT_NAME, CI_CONCLUSION, CI_EVENT)
//     bun scripts/release/release.ts decide beta-publish|stable-promote|stable-publish
//     bun scripts/release/release.ts code-scanning <branch>        (GITHUB_TOKEN, GITHUB_REPOSITORY)
//     bun scripts/release/release.ts check-release-body <version> <published-body-file>
//     bun scripts/release/release.ts promote-pull-request <version>
//
// The decisions live in `release-decisions.ts`; this file only reads git, the files and GitHub.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parseReadmeStatus } from "../acceptance";
import { workspaceVersion } from "../version";
import {
  fetchCiConclusion,
  fetchCodeScanningAlerts,
  fetchOpenReleasePullRequestNumbers,
  fetchRunOnBranch,
  fetchWorkflowJobs,
} from "./github-api";
import {
  decidePublication,
  decidePublishRun,
  findCodeScanningBlockers,
  findNextReleaseNumber,
  findReleaseBlockers,
  findReleaseBodyDifferences,
  findReleasePullRequestProblems,
  findUnfinishedFeatures,
  findUnpassedWorkflows,
  findUnpublishedVersion,
  findUntestedSystems,
  planPromotePullRequest,
  planReleasePullRequest,
  type PublicationWorkflow,
  publicationWorkflows,
  readReleaseBody,
  releaseBodyProblem,
  releasePullRequestDescription,
  workflowsOfStable,
} from "./release-decisions";

const root = join(import.meta.dir, "..", "..");
const releaseBranchName = "develop";

class ReleaseRefused extends Error {}

function readTagNames(): string[] {
  const result = spawnSync("git", ["tag", "--list", "v*"], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git tag --list failed: ${result.stderr}`);
  }
  return result.stdout.split("\n").filter(Boolean);
}

function readRepositoryFile(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

function requireVersionArgument(version: string | undefined): string {
  if (!version) {
    throw new Error("Give a version, for example 0.1.0-beta.1");
  }
  return version;
}

/** Writes `name=value` lines for the step's outputs when run in a workflow. */
function writeStepOutputs(outputs: Record<string, string>): void {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) {
    return;
  }
  const lines = Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`);
  appendFileSync(outputPath, lines.join(""));
}

function requiredVariable(name: string): string {
  const value = process.env[name] ?? "";
  if (value === "") {
    throw new Error(`${name} is not set`);
  }
  return value;
}

/** The commit a release is made of; GITHUB_SHA is another one in a run that another run started. */
function requiredReleaseCommit(): { commitSha: string; branchName: string } {
  return {
    commitSha: requiredVariable("COMMIT_SHA"),
    branchName: requiredVariable("COMMIT_BRANCH"),
  };
}

async function checkReadiness(): Promise<void> {
  const commitSha = requiredVariable("GITHUB_SHA");
  const [ciConclusion, openReleasePullRequestNumbers, codeScanning] = await Promise.all([
    fetchCiConclusion(commitSha),
    fetchOpenReleasePullRequestNumbers(),
    fetchCodeScanningAlerts(releaseBranchName),
  ]);
  const blockers = findReleaseBlockers({
    ciConclusion,
    openReleasePullRequestNumbers,
    codeScanningAlerts: codeScanning.alerts,
    codeScanningProblem: codeScanning.problem,
    unpublishedVersion: findUnpublishedVersion(
      workspaceVersion(readRepositoryFile("Cargo.toml")),
      readTagNames(),
    ),
  });
  if (blockers.length > 0) {
    throw new ReleaseRefused(
      `The release is refused:\n${blockers.map((blocker) => `- ${blocker}`).join("\n")}`,
    );
  }
  console.log(
    `Ready to release ${commitSha}: CI passed, no code scanning alert is open on ${releaseBranchName}, no release is in progress.`,
  );
}

/** DR-08.4: a stable release has every feature of Phase 0 to Phase 4b. */
function checkFinishedFeatures(): void {
  const unfinishedFeatures = findUnfinishedFeatures(
    parseReadmeStatus(readRepositoryFile("docs/plans/acceptance/README.md")).rows,
  );
  if (unfinishedFeatures.length > 0) {
    throw new ReleaseRefused(
      `The stable release is refused, since features of Phase 0 to Phase 4b are neither Accepted nor Dropped:\n${unfinishedFeatures.map((feature) => `- ${feature}`).join("\n")}`,
    );
  }
  console.log("Every feature of Phase 0 to Phase 4b is Accepted or Dropped.");
}

/** The CI run that a push of the release's commit started, for the steps that follow (DR-04.4). */
async function printCiRun(): Promise<void> {
  const { commitSha, branchName } = requiredReleaseCommit();
  const ciRun = await fetchRunOnBranch("ci.yml", commitSha, branchName);
  writeStepOutputs({
    run_id: ciRun === null ? "" : String(ciRun.id),
    conclusion: ciRun === null ? "" : (ciRun.conclusion ?? ciRun.status),
    event: ciRun?.event ?? "",
  });
  console.log(ciRun === null ? "CI has not run on this commit." : JSON.stringify(ciRun));
}

/** DR-08.5: the given CI run tested macOS and Windows. */
async function checkTestedSystems(runId: string | undefined): Promise<void> {
  if (!runId) {
    throw new ReleaseRefused(
      "The stable release is refused: CI has not run on this commit, so nothing was tested on macOS and Windows",
    );
  }
  const untestedSystems = findUntestedSystems(await fetchWorkflowJobs(runId));
  if (untestedSystems.length > 0) {
    throw new ReleaseRefused(
      `The stable release is refused, since the Rust tests did not pass on every system in CI run ${runId}:\n${untestedSystems.map((system) => `- ${system}`).join("\n")}`,
    );
  }
  console.log(`The Rust tests passed on macOS and on Windows in CI run ${runId}.`);
}

/** DR-08.10: CI, Platforms and Platforms server have each passed on the release's commit. */
async function checkTestedPlatforms(): Promise<void> {
  const { commitSha, branchName } = requiredReleaseCommit();
  const runs = await Promise.all(
    workflowsOfStable.map(async ({ workflowName, fileName }) => ({
      workflowName,
      fileName,
      run: await fetchRunOnBranch(fileName, commitSha, branchName),
    })),
  );
  const unpassedWorkflows = findUnpassedWorkflows(branchName, runs);
  if (unpassedWorkflows.length > 0) {
    throw new ReleaseRefused(
      `The stable release is refused, since not every workflow it needs has passed on ${commitSha}:\n${unpassedWorkflows.map((problem) => `- ${problem}`).join("\n")}`,
    );
  }
  console.log(
    `${workflowsOfStable.map(({ workflowName }) => workflowName).join(", ")} have passed on ${commitSha}.`,
  );
}

function printReleasePullRequest(version: string): void {
  const problem = releaseBodyProblem(readReleaseBody(readRepositoryFile("CHANGELOG.md"), version));
  if (problem !== null) {
    throw new ReleaseRefused(`The release is refused: ${problem}`);
  }
  const releasePullRequest = planReleasePullRequest(version, findNextReleaseNumber(readTagNames()));
  writeStepOutputs(releasePullRequest);
  console.log(JSON.stringify(releasePullRequest));
}

/** DR-04.1: prints the description, or refuses the release when the `pr` check would. */
function printReleaseDescription(version: string): void {
  const description = releasePullRequestDescription(
    readReleaseBody(readRepositoryFile("CHANGELOG.md"), version),
    version,
  );
  const { title } = planReleasePullRequest(version, findNextReleaseNumber(readTagNames()));
  const problems = findReleasePullRequestProblems(title, description);
  if (problems.length > 0) {
    throw new ReleaseRefused(
      `The release is refused, since the pr check would fail on its pull request: ${problems.join("; ")}`,
    );
  }
  console.log(description);
}

function printPublishTrigger(): void {
  const publishRun = decidePublishRun({
    eventName: process.env.GITHUB_EVENT_NAME ?? "",
    ciConclusion: process.env.CI_CONCLUSION ?? "",
    ciEvent: process.env.CI_EVENT ?? "",
  });
  writeStepOutputs({ is_publish: String(publishRun.isPublish) });
  console.log(publishRun.reason);
}

function requirePublicationWorkflow(workflowName: string | undefined): PublicationWorkflow {
  const publicationWorkflow = publicationWorkflows.find((workflow) => workflow === workflowName);
  if (publicationWorkflow === undefined) {
    throw new Error(`Choose a workflow: ${publicationWorkflows.join(", ")}`);
  }
  return publicationWorkflow;
}

function printPublicationDecision(publicationWorkflow: PublicationWorkflow): void {
  const decision = decidePublication(
    publicationWorkflow,
    workspaceVersion(readRepositoryFile("Cargo.toml")),
    readTagNames(),
  );
  writeStepOutputs(
    decision.shouldAct
      ? { should_act: "true", version: decision.version, tag_name: decision.tagName }
      : { should_act: "false", version: "", tag_name: "" },
  );
  console.log(JSON.stringify(decision));
}

async function checkCodeScanning(branchName: string | undefined): Promise<void> {
  if (!branchName) {
    throw new Error("Give a branch, for example develop");
  }
  const codeScanning = await fetchCodeScanningAlerts(branchName);
  const blockers = findCodeScanningBlockers(codeScanning.alerts, codeScanning.problem);
  if (blockers.length > 0) {
    throw new ReleaseRefused(
      `The release is refused:\n${blockers.map((blocker) => `- ${blocker}`).join("\n")}`,
    );
  }
  console.log(`No code scanning alert is open on ${branchName}.`);
}

function checkReleaseBody(version: string, publishedBodyPath: string | undefined): void {
  if (!publishedBodyPath) {
    throw new Error("Give the file holding the published release body");
  }
  const differences = findReleaseBodyDifferences(
    readReleaseBody(readRepositoryFile("CHANGELOG.md"), version),
    readFileSync(publishedBodyPath, "utf8"),
  );
  if (differences.length > 0) {
    throw new ReleaseRefused(
      `The published body of ${version} is not its changelog section word for word:\n${differences.map((difference) => `- ${difference}`).join("\n")}`,
    );
  }
  console.log(`The published body of ${version} is its changelog section word for word.`);
}

function printPromotePullRequest(version: string): void {
  const promotePullRequest = planPromotePullRequest(version, findNextReleaseNumber(readTagNames()));
  writeStepOutputs(promotePullRequest);
  console.log(JSON.stringify(promotePullRequest));
}

async function main(args: string[]): Promise<void> {
  const [command, ...rest] = args;
  switch (command) {
    case "readiness":
      await checkReadiness();
      return;
    case "finished-features":
      checkFinishedFeatures();
      return;
    case "ci-run":
      await printCiRun();
      return;
    case "tested-systems":
      await checkTestedSystems(rest[0]);
      return;
    case "tested-platforms":
      await checkTestedPlatforms();
      return;
    case "release-number":
      console.log(findNextReleaseNumber(readTagNames()));
      return;
    case "release-body":
      console.log(
        readReleaseBody(readRepositoryFile("CHANGELOG.md"), requireVersionArgument(rest[0])),
      );
      return;
    case "release-description":
      printReleaseDescription(requireVersionArgument(rest[0]));
      return;
    case "release-pull-request":
      printReleasePullRequest(requireVersionArgument(rest[0]));
      return;
    case "publish-trigger":
      printPublishTrigger();
      return;
    case "decide":
      printPublicationDecision(requirePublicationWorkflow(rest[0]));
      return;
    case "code-scanning":
      await checkCodeScanning(rest[0]);
      return;
    case "check-release-body":
      checkReleaseBody(requireVersionArgument(rest[0]), rest[1]);
      return;
    case "promote-pull-request":
      printPromotePullRequest(requireVersionArgument(rest[0]));
      return;
    default:
      throw new Error(
        "Commands: readiness, finished-features, ci-run, tested-systems <ci-run-id>, tested-platforms, release-number, release-body <version>, release-description <version>, release-pull-request <version>, publish-trigger, decide <workflow>, code-scanning <branch>, check-release-body <version> <file>, promote-pull-request <version>",
      );
  }
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    const message = (error as Error).message;
    console.error(error instanceof ReleaseRefused ? message : `release.ts: ${message}`);
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(`::error::${message.split("\n")[0]}`);
    }
    process.exit(1);
  }
}
