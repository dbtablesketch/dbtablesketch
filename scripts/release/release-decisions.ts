// What the release workflows decide, as pure functions with no I/O
// (docs/plans/08-releases.md, Workflows; docs/plans/archive/release-workflows/release-design.md).
// `release.ts` reads the repository and GitHub, then asks these functions what to do.
import type { StatusRow } from "../acceptance";
import { pullRequestProblems } from "../ci/pr-check";
import { formatVersion, parseVersion, releaseNotes } from "../version";

/** A pull request a release workflow opens. */
export type ReleasePullRequest = { title: string; base: string; head: string };

/** What Prepare release reads before it writes anything (DR-04.4). */
export type ReleaseReadiness = {
  /** The latest CI run's conclusion on the commit, its status while it runs, null without a run. */
  ciConclusion: string | null;
  /** Open release pull requests into develop and open develop into main pull requests. */
  openReleasePullRequestNumbers: number[];
  /** One line per open code scanning alert. */
  codeScanningAlerts: string[];
  /** Why the code scanning alerts could not be read, or null when they were. */
  codeScanningProblem: string | null;
  /** A version in the code that has no tag yet: merged but not published. */
  unpublishedVersion: string | null;
};

/** GitHub's limit on a pull request description, in characters. */
export const pullRequestBodyLimit = 65536;

/** GitHub's limit on a release's body, in characters. */
export const releaseBodyLimit = 125000;

/** Tags that name a release (`v0.1.0`, `v0.1.0-beta.1`). */
function releaseTagNames(existingTagNames: string[]): string[] {
  return existingTagNames.filter(
    (tagName) => tagName.startsWith("v") && parseVersion(tagName.slice(1)) !== null,
  );
}

/** REL-N for the next release: one more than the number of release tags (D5). */
export function findNextReleaseNumber(existingTagNames: string[]): number {
  return releaseTagNames(existingTagNames).length + 1;
}

/** The pull request Prepare release opens into develop (DR-04.1). */
export function planReleasePullRequest(version: string, releaseNumber: number): ReleasePullRequest {
  if (parseVersion(version) === null) {
    throw new Error(`${version} is not a version`);
  }
  return {
    title: `chore:[REL-${releaseNumber}] release ${version}`,
    base: "develop",
    head: `release/v${version}`,
  };
}

/**
 * Why open code scanning alerts hold a release back, empty when none is open. Alerts that
 * could not be read refuse too, never read as "no alerts" (DR-04.4).
 */
export function findCodeScanningBlockers(
  codeScanningAlerts: string[],
  codeScanningProblem: string | null,
): string[] {
  const blockers: string[] = [];
  if (codeScanningProblem !== null) {
    blockers.push(
      `Code scanning alerts could not be read (${codeScanningProblem}); a release needs proof that none is open`,
    );
  }
  for (const alert of codeScanningAlerts) {
    blockers.push(`Code scanning alert open: ${alert}`);
  }
  return blockers;
}

/** Every reason a release may not be prepared now, empty when it may (DR-04.4). */
export function findReleaseBlockers(readiness: ReleaseReadiness): string[] {
  const blockers: string[] = [];
  if (readiness.ciConclusion === null) {
    blockers.push("CI has not run on this commit; a release needs a passing CI run");
  } else if (readiness.ciConclusion !== "success") {
    blockers.push(
      `CI on this commit is ${readiness.ciConclusion}; a release needs a passing CI run`,
    );
  }
  blockers.push(
    ...findCodeScanningBlockers(readiness.codeScanningAlerts, readiness.codeScanningProblem),
  );
  for (const pullRequestNumber of readiness.openReleasePullRequestNumbers) {
    blockers.push(`Release pull request #${pullRequestNumber} is still open`);
  }
  if (readiness.unpublishedVersion !== null) {
    blockers.push(
      `${readiness.unpublishedVersion} is in the code but has no tag yet; publish it before preparing another release`,
    );
  }
  return blockers;
}

/** The last phase before 1.0.0 is Phase 4b; features of Phase 5 and later hold no stable back. */
const firstPhaseAfterStable = 5;

/** Whether a stable release needs a phase's features; a phase that cannot be read counts too. */
function isPhaseOfStable(phase: string): boolean {
  const phaseNumber = /^Phase (\d+)[a-z]?$/.exec(phase)?.[1];
  return phaseNumber === undefined || Number(phaseNumber) < firstPhaseAfterStable;
}

/**
 * The features of Phase 0 to Phase 4b that are neither Accepted nor Dropped in the table of
 * docs/plans/acceptance/README.md (DR-08.4), one line each. A table without a feature could not
 * be read, so it is refused, never taken for "all done".
 */
export function findUnfinishedFeatures(status: StatusRow[]): string[] {
  if (status.length === 0) {
    return ["The table of docs/plans/acceptance/README.md has no feature that could be read"];
  }
  return status
    .filter((feature) => isPhaseOfStable(feature.phase))
    .filter((feature) => !/^(Accepted|Dropped)\b/.test(feature.status))
    .map((feature) => `${feature.id} ${feature.name} (${feature.phase}): ${feature.status}`);
}

/** A job of a CI run as GitHub's REST API gives it, as far as the release reads it. */
export type WorkflowJob = {
  name: string;
  /** What the job asked of its runner, for example `macos-latest`. */
  labels: string[];
  status: string;
  conclusion: string | null;
  run_attempt: number;
};

/** The systems besides Linux whose Rust tests a stable release needs, with their job in ci.yml. */
export const systemsOfStable = [
  { systemName: "macOS", jobName: "rust (macos-latest)", runnerPrefix: "macos-" },
  { systemName: "Windows", jobName: "rust (windows-latest)", runnerPrefix: "windows-" },
] as const;

/**
 * Why the Rust tests of a CI run do not show that macOS and Windows work, empty when they do
 * (DR-08.5). The runner is read and not only the name, since both jobs also pass on Ubuntu when
 * they had nothing to test. Of a job that ran again the last attempt counts.
 */
export function findUntestedSystems(jobs: WorkflowJob[]): string[] {
  return systemsOfStable.flatMap(({ systemName, jobName, runnerPrefix }) => {
    const [lastJob] = jobs
      .filter((job) => job.name === jobName)
      .sort((left, right) => right.run_attempt - left.run_attempt);
    if (lastJob === undefined) {
      return [`${systemName}: the CI run has no job "${jobName}"`];
    }
    if (!lastJob.labels.some((label) => label.startsWith(runnerPrefix))) {
      return [
        `${systemName}: "${jobName}" ran on ${lastJob.labels.join(", ") || "an unknown runner"}, so it tested nothing there`,
      ];
    }
    if (lastJob.conclusion !== "success") {
      return [`${systemName}: "${jobName}" is ${lastJob.conclusion ?? lastJob.status}`];
    }
    return [];
  });
}

/** The workflows that each need a passed run on the commit of a stable release (DR-08.10). */
export const workflowsOfStable = [
  { workflowName: "CI", fileName: "ci.yml" },
  { workflowName: "Platforms", fileName: "platforms.yml" },
  { workflowName: "Platforms server", fileName: "platforms-server.yml" },
] as const;

/** The newest run of a workflow on a commit, as far as the release reads it. */
export type CommitRun = {
  id: number;
  event: string;
  status: string;
  /** How its last attempt ended, null while it runs or waits for a runner. */
  conclusion: string | null;
};

/**
 * Why a commit may not be released as a stable, one line for each workflow whose newest run on it has
 * not passed, with what to do about it; empty when all have (DR-08.10). A run is read as a whole, so
 * one job that failed or was cancelled is enough, and its last attempt counts.
 */
export function findUnpassedWorkflows(
  branchName: string,
  runs: { workflowName: string; fileName: string; run: CommitRun | null }[],
): string[] {
  return runs.flatMap(({ workflowName, fileName, run }) => {
    if (run === null) {
      return [
        `${workflowName}: it has not run on this commit. Start it with \`gh workflow run ${fileName} --ref ${branchName}\`, while this is still the newest commit there`,
      ];
    }
    if (run.status !== "completed") {
      return [
        `${workflowName}: run ${run.id} is ${run.status}. Nothing to do: it may wait for a free Mac, and Publish stable starts again by itself when it ends`,
      ];
    }
    if (run.conclusion !== "success") {
      return [
        `${workflowName}: run ${run.id} is ${run.conclusion ?? "unknown"}. If no Mac was free, or a test failed that passes otherwise, \`gh run rerun ${run.id} --failed\`; Publish stable starts again by itself when it ends. A real fault needs a fix on develop`,
      ];
    }
    return [];
  });
}

/** The version in the code when it was merged but not published, else null. */
export function findUnpublishedVersion(
  versionInCode: string,
  existingTagNames: string[],
): string | null {
  if (versionInCode === "0.0.0") {
    return null;
  }
  return existingTagNames.includes(`v${versionInCode}`) ? null : versionInCode;
}

/**
 * The release notes for a version, word for word from the changelog: `[Unreleased]` for a
 * beta, the dated `[x.y.z]` section for a stable (after `version.ts changelog` dated it).
 */
export function readReleaseBody(changelog: string, version: string): string {
  const parsedVersion = parseVersion(version);
  if (parsedVersion === null) {
    throw new Error(`${version} is not a version`);
  }
  return parsedVersion.beta === null ? releaseNotes(changelog, version) : releaseNotes(changelog);
}

/**
 * Why the notes cannot be a release's body, or null when they can. The body is the section word
 * for word, so notes past the limit are refused, never cut (D7).
 */
export function releaseBodyProblem(body: string): string | null {
  if (body.trim() === "") {
    return "The release notes are empty; add the changes under [Unreleased] in CHANGELOG.md";
  }
  if (body.length > releaseBodyLimit) {
    return `The release notes are ${body.length} characters, past the ${releaseBodyLimit} character limit of a release`;
  }
  return null;
}

const hostedAiService = "(?:OpenAI|Anthropic)";
/** One AI service's name, or a list of them such as "OpenAI, Anthropic" or "OpenAI or Anthropic". */
const hostedAiServices = new RegExp(
  String.raw`\b${hostedAiService}\b(?:(?:,? (?:or|and) |, )${hostedAiService}\b)*`,
  "g",
);

/**
 * The release pull request's description (DR-04.1): the notes, or, when they are longer than a
 * description may be, where to read them. A pull request never names an AI service
 * (`scripts/ci/pr-check.ts`), so the description says "a hosted AI service" where the notes name
 * one. The changelog and the published release keep the notes word for word.
 */
export function releasePullRequestDescription(body: string, version: string): string {
  const description = body.replace(hostedAiServices, "a hosted AI service");
  if (description.length <= pullRequestBodyLimit) {
    return description;
  }
  return [
    `Release ${version}.`,
    "",
    `The release notes are ${body.length} characters, more than a pull request description can hold. They are in \`CHANGELOG.md\` on this branch, and the published release has them word for word.`,
  ].join("\n");
}

/**
 * Why the `pr` check would fail on the release pull request (DR-04.1). Prepare release asks before
 * it opens one, in the dry run too. The title is also the message of its only commit.
 */
export function findReleasePullRequestProblems(title: string, description: string): string[] {
  return pullRequestProblems({ title, author: "", body: description, commits: [] });
}

/** The workflows that act on the version in the code once CI passed on it. */
export type PublicationWorkflow = "beta-publish" | "stable-promote" | "stable-publish";

export const publicationWorkflows: PublicationWorkflow[] = [
  "beta-publish",
  "stable-promote",
  "stable-publish",
];

/** What a publication workflow does for the version in the code. */
export type PublicationDecision =
  { shouldAct: true; version: string; tagName: string } | { shouldAct: false; reason: string };

/**
 * Whether a publication workflow has work to do: Publish beta for an untagged beta version,
 * Promote stable and Publish stable for an untagged stable version (DR-04.2, DR-04.3). A
 * version that is already tagged needs nothing, so every push and every re-run is safe.
 */
export function decidePublication(
  publicationWorkflow: PublicationWorkflow,
  versionInCode: string,
  existingTagNames: string[],
): PublicationDecision {
  const parsedVersion = parseVersion(versionInCode);
  if (parsedVersion === null) {
    return { shouldAct: false, reason: `${versionInCode} is not a version` };
  }
  const version = formatVersion(parsedVersion);
  if (version === "0.0.0") {
    return { shouldAct: false, reason: "No release has been prepared yet; run Prepare release" };
  }
  const tagName = `v${version}`;
  if (existingTagNames.includes(tagName)) {
    return { shouldAct: false, reason: `${tagName} is already published` };
  }
  const isBeta = parsedVersion.beta !== null;
  const isWorkflowForBetas = publicationWorkflow === "beta-publish";
  if (isBeta !== isWorkflowForBetas) {
    return {
      shouldAct: false,
      reason: `${version} is ${isBeta ? "a beta" : "a stable"} version; ${publicationWorkflow} leaves it alone`,
    };
  }
  return { shouldAct: true, version, tagName };
}

/** The run that started a publication workflow: its event and the CI run it followed. */
export type PublicationTrigger = {
  /** `workflow_run` after CI, `workflow_dispatch` for a dry run by hand. */
  eventName: string;
  /** The CI run's conclusion, empty when not started by CI. */
  ciConclusion: string;
  /** The event CI ran for (`push`, `pull_request`), empty when not started by CI. */
  ciEvent: string;
};

/**
 * Whether this run may publish or open a pull request: only after CI passed on a push. Any
 * other CI conclusion holds the release back (DR-04.4), and a run by hand is a dry run.
 */
export function decidePublishRun(trigger: PublicationTrigger): {
  isPublish: boolean;
  reason: string;
} {
  if (trigger.eventName !== "workflow_run") {
    return {
      isPublish: false,
      reason: `Dry run: started by ${trigger.eventName}, so nothing is published`,
    };
  }
  if (trigger.ciConclusion !== "success") {
    return {
      isPublish: false,
      reason: `CI on this commit is ${trigger.ciConclusion || "unknown"}; nothing is published until CI passes`,
    };
  }
  if (trigger.ciEvent !== "push") {
    return {
      isPublish: false,
      reason: `CI ran for ${trigger.ciEvent || "an unknown event"}, not a push; nothing is published`,
    };
  }
  return { isPublish: true, reason: "CI passed on a push" };
}

function normalizedBodyLines(body: string): string[] {
  return body
    .replaceAll("\r\n", "\n")
    .trim()
    .split("\n")
    .map((line) => line.trimEnd());
}

/**
 * Where a published release body differs from its changelog section, line by line, empty
 * when it is word for word (DR-04.2). Line ends and trailing spaces are not counted.
 */
export function findReleaseBodyDifferences(expectedBody: string, publishedBody: string): string[] {
  const expectedLines = normalizedBodyLines(expectedBody);
  const publishedLines = normalizedBodyLines(publishedBody);
  const lineCount = Math.max(expectedLines.length, publishedLines.length);
  const differences: string[] = [];
  for (let lineIndex = 0; lineIndex < lineCount; lineIndex += 1) {
    const expectedLine = expectedLines[lineIndex] ?? "(no line)";
    const publishedLine = publishedLines[lineIndex] ?? "(no line)";
    if (expectedLine !== publishedLine) {
      differences.push(
        `line ${lineIndex + 1}: expected "${expectedLine}", published "${publishedLine}"`,
      );
    }
  }
  return differences;
}

/** The develop into main pull request Promote stable opens for a stable version (DR-04.3). */
export function planPromotePullRequest(version: string, releaseNumber: number): ReleasePullRequest {
  const parsedVersion = parseVersion(version);
  if (parsedVersion === null) {
    throw new Error(`${version} is not a version`);
  }
  if (parsedVersion.beta !== null) {
    throw new Error(`${version} is a beta; only a stable version is promoted to main`);
  }
  return {
    title: `chore:[REL-${releaseNumber}] promote ${version} to main`,
    base: "main",
    head: "develop",
  };
}
