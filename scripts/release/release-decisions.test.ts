import { describe, expect, test } from "bun:test";

import type { StatusRow } from "../acceptance";
import {
  type CommitRun,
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
  pullRequestBodyLimit,
  readReleaseBody,
  releaseBodyLimit,
  releaseBodyProblem,
  releasePullRequestDescription,
  type ReleaseReadiness,
  type WorkflowJob,
  workflowsOfStable,
} from "./release-decisions";

const changelog = `# Changelog

## [Unreleased]

### Added

- Tables and columns on the canvas.
- DBML code mode.

### Fixed

- Undo after a paste.

## [0.0.1] - 2026-01-01

- First notes.
`;

const unreleasedSection = `### Added

- Tables and columns on the canvas.
- DBML code mode.

### Fixed

- Undo after a paste.`;

const readyToRelease: ReleaseReadiness = {
  ciConclusion: "success",
  openReleasePullRequestNumbers: [],
  codeScanningAlerts: [],
  codeScanningProblem: null,
  unpublishedVersion: null,
};

describe("Prepare release: the pull request", () => {
  test("DR-04.1 bump minor with no tags opens chore:[REL-1] release 0.1.0-beta.1 into develop", () => {
    expect(planReleasePullRequest("0.1.0-beta.1", findNextReleaseNumber([]))).toEqual({
      title: "chore:[REL-1] release 0.1.0-beta.1",
      base: "develop",
      head: "release/v0.1.0-beta.1",
    });
  });

  test("DR-04.1 the release number is one more than the number of release tags", () => {
    expect(findNextReleaseNumber([])).toBe(1);
    expect(findNextReleaseNumber(["v0.1.0-beta.1"])).toBe(2);
    expect(findNextReleaseNumber(["v0.1.0-beta.1", "v0.1.0-beta.2", "v0.1.0"])).toBe(4);
    expect(findNextReleaseNumber(["v0.1.0-beta.1", "vnext", "v1", "nightly"])).toBe(2);
  });

  test("DR-04.1 a stable release pull request names the stable version", () => {
    expect(planReleasePullRequest("0.1.0", 3)).toEqual({
      title: "chore:[REL-3] release 0.1.0",
      base: "develop",
      head: "release/v0.1.0",
    });
    expect(() => planReleasePullRequest("next", 1)).toThrow("next is not a version");
  });

  test("DR-04.1 a beta's description is the [Unreleased] section word for word", () => {
    expect(readReleaseBody(changelog, "0.1.0-beta.1")).toBe(unreleasedSection);
  });

  test("DR-04.1 a stable's description is its dated section word for word", () => {
    const dated = changelog.replace(
      "## [Unreleased]",
      "## [Unreleased]\n\n## [0.1.0] - 2026-12-11",
    );
    expect(readReleaseBody(dated, "0.1.0")).toBe(unreleasedSection);
    expect(() => readReleaseBody(changelog, "0.2.0")).toThrow("no [0.2.0] section");
  });

  test("DR-04.1 notes past the limit of a release are refused, never cut", () => {
    expect(releaseBodyProblem(unreleasedSection)).toBeNull();
    expect(releaseBodyProblem("x".repeat(releaseBodyLimit))).toBeNull();
    expect(releaseBodyProblem("x".repeat(releaseBodyLimit + 1))).toBe(
      "The release notes are 125001 characters, past the 125000 character limit of a release",
    );
  });

  test("DR-04.1 the description is the notes, or says where they are when they do not fit", () => {
    const longestDescription = "x".repeat(pullRequestBodyLimit);
    expect(releasePullRequestDescription(unreleasedSection, "0.1.0-beta.2")).toBe(
      unreleasedSection,
    );
    expect(releasePullRequestDescription(longestDescription, "0.1.0-beta.2")).toBe(
      longestDescription,
    );
    const description = releasePullRequestDescription(`${longestDescription}x`, "0.1.0-beta.2");
    expect(description).toStartWith("Release 0.1.0-beta.2.");
    expect(description).toContain("The release notes are 65537 characters");
    expect(description).toContain("`CHANGELOG.md`");
    expect(description.length).toBeLessThan(500);
  });

  test("DR-04.1 the description alone says a hosted AI service where the notes name one", () => {
    const notes = (services: string) => `- An assistant answers questions. It uses ${services}.`;
    for (const services of [
      "OpenAI",
      "OpenAI or Anthropic",
      "OpenAI, Anthropic",
      "Anthropic, and OpenAI",
    ]) {
      expect(releasePullRequestDescription(notes(services), "0.1.0-beta.5")).toBe(
        notes("a hosted AI service"),
      );
    }
    const named = notes("OpenAI, Anthropic or a model of your own");
    expect(releasePullRequestDescription(named, "0.1.0-beta.5")).toBe(
      notes("a hosted AI service or a model of your own"),
    );
    expect(readReleaseBody(`## [Unreleased]\n\n${named}\n`, "0.1.0-beta.5")).toBe(named);
  });

  test("DR-04.1 a title or description the pr check would refuse is found before the pull request", () => {
    const { title } = planReleasePullRequest("0.1.0-beta.5", 5);
    const named = "- It uses OpenAI, Anthropic or a model of your own.";
    expect(findReleasePullRequestProblems(title, named)).toEqual([
      "Title or description: the name of an AI tool",
    ]);
    expect(
      findReleasePullRequestProblems(title, releasePullRequestDescription(named, "0.1.0-beta.5")),
    ).toEqual([]);
    expect(findReleasePullRequestProblems("Release 0.1.0-beta.5", unreleasedSection)).toEqual([
      'Title: "Release 0.1.0-beta.5" does not follow the commit format (feat:[#12] summary)',
    ]);
  });

  test("DR-04.1 empty notes are refused", () => {
    expect(releaseBodyProblem("")).toContain("The release notes are empty");
    expect(releaseBodyProblem(" \n\n")).toContain("The release notes are empty");
  });
});

describe("Prepare release: refusals", () => {
  test("DR-04.4 CI passed, no alert and no release in progress: nothing blocks", () => {
    expect(findReleaseBlockers(readyToRelease)).toEqual([]);
  });

  test("DR-04.4 CI that failed, was cancelled, is still running or never ran refuses", () => {
    for (const ciConclusion of ["failure", "cancelled", "timed_out", "in_progress", "queued"]) {
      expect(findReleaseBlockers({ ...readyToRelease, ciConclusion })).toEqual([
        `CI on this commit is ${ciConclusion}; a release needs a passing CI run`,
      ]);
    }
    expect(findReleaseBlockers({ ...readyToRelease, ciConclusion: null })).toEqual([
      "CI has not run on this commit; a release needs a passing CI run",
    ]);
  });

  test("DR-04.4 an open code scanning alert refuses", () => {
    expect(
      findReleaseBlockers({
        ...readyToRelease,
        codeScanningAlerts: ["#7 js/xss (high) in apps/web/src/main.ts"],
      }),
    ).toEqual(["Code scanning alert open: #7 js/xss (high) in apps/web/src/main.ts"]);
  });

  test("DR-04.4 code scanning alerts that cannot be read refuse (fails closed)", () => {
    expect(
      findReleaseBlockers({
        ...readyToRelease,
        codeScanningProblem:
          "GitHub answered 403 for /code-scanning/alerts: Resource not accessible",
      }),
    ).toEqual([
      "Code scanning alerts could not be read (GitHub answered 403 for /code-scanning/alerts: Resource not accessible); a release needs proof that none is open",
    ]);
  });

  test("DR-04.4 a release in progress refuses: an open release pull request or an untagged version", () => {
    expect(
      findReleaseBlockers({
        ...readyToRelease,
        openReleasePullRequestNumbers: [612],
        unpublishedVersion: "0.1.0-beta.1",
      }),
    ).toEqual([
      "Release pull request #612 is still open",
      "0.1.0-beta.1 is in the code but has no tag yet; publish it before preparing another release",
    ]);
  });

  test("DR-04.4 every blocker is listed at once", () => {
    expect(
      findReleaseBlockers({
        ciConclusion: "failure",
        openReleasePullRequestNumbers: [1, 2],
        codeScanningAlerts: ["#3 rule (low) in a.ts"],
        codeScanningProblem: null,
        unpublishedVersion: null,
      }),
    ).toHaveLength(4);
  });

  test("DR-04.4 a merged version without its tag is a release in progress", () => {
    expect(findUnpublishedVersion("0.0.0", [])).toBeNull();
    expect(findUnpublishedVersion("0.1.0-beta.1", [])).toBe("0.1.0-beta.1");
    expect(findUnpublishedVersion("0.1.0-beta.1", ["v0.1.0-beta.1"])).toBeNull();
    expect(findUnpublishedVersion("0.1.0", ["v0.1.0-beta.1"])).toBe("0.1.0");
  });
});

describe("Prepare release: a stable with unfinished features", () => {
  const feature = (id: string, phase: string, status: string): StatusRow => ({
    id,
    name: `Feature ${id}`,
    phase,
    criteria: 1,
    status,
  });

  test("DR-08.4 a feature that is neither Accepted nor Dropped refuses stable and is named", () => {
    expect(
      findUnfinishedFeatures([
        feature("CR-01", "Phase 0", "Accepted 2026-12-24"),
        feature("CV-01", "Phase 1", "In progress"),
        feature("SV-01", "Phase 1b", "Not started"),
        feature("DR-08", "Phase 4b", "In progress"),
        feature("CV-02", "Phase 1", "Dropped"),
      ]),
    ).toEqual([
      "CV-01 Feature CV-01 (Phase 1): In progress",
      "SV-01 Feature SV-01 (Phase 1b): Not started",
      "DR-08 Feature DR-08 (Phase 4b): In progress",
    ]);
  });

  test("DR-08.4 stable is not refused once every feature up to Phase 4b is Accepted or Dropped", () => {
    expect(
      findUnfinishedFeatures([
        feature("CR-01", "Phase 0", "Accepted 2026-12-24"),
        feature("CV-02", "Phase 1", "Dropped"),
        feature("DR-08", "Phase 4b", "Accepted 2027-01-20"),
        feature("TB-99", "Phase 5", "Not started"),
      ]),
    ).toEqual([]);
  });

  test("DR-08.4 a table or a phase that cannot be read refuses (fails closed)", () => {
    expect(findUnfinishedFeatures([])).toHaveLength(1);
    expect(findUnfinishedFeatures([feature("CV-01", "Later", "In progress")])).toHaveLength(1);
  });
});

describe("Publish stable: the Rust tests on macOS and Windows", () => {
  const job = (name: string, label: string, changes: Partial<WorkflowJob> = {}): WorkflowJob => ({
    name,
    labels: [label],
    status: "completed",
    conclusion: "success",
    run_attempt: 1,
    ...changes,
  });
  const macosJob = job("rust (macos-latest)", "macos-latest");
  const windowsJob = job("rust (windows-latest)", "windows-latest");
  const linuxJob = job("rust (ubuntu-latest)", "ubuntu-latest");

  test("DR-08.5 a commit whose tests passed on macOS and on Windows is not refused", () => {
    expect(findUntestedSystems([linuxJob, macosJob, windowsJob])).toEqual([]);
  });

  test("DR-08.5 jobs that passed on Ubuntu, since they had nothing to test, refuse", () => {
    expect(
      findUntestedSystems([
        linuxJob,
        job("rust (macos-latest)", "ubuntu-latest"),
        job("rust (windows-latest)", "ubuntu-latest"),
      ]),
    ).toEqual([
      'macOS: "rust (macos-latest)" ran on ubuntu-latest, so it tested nothing there',
      'Windows: "rust (windows-latest)" ran on ubuntu-latest, so it tested nothing there',
    ]);
  });

  test("DR-08.5 a job that failed, still waits for a Mac or is missing refuses", () => {
    expect(
      findUntestedSystems([{ ...macosJob, status: "queued", conclusion: null }, windowsJob]),
    ).toEqual(['macOS: "rust (macos-latest)" is queued']);
    expect(findUntestedSystems([macosJob, { ...windowsJob, conclusion: "failure" }])).toEqual([
      'Windows: "rust (windows-latest)" is failure',
    ]);
    expect(findUntestedSystems([macosJob])).toEqual([
      'Windows: the CI run has no job "rust (windows-latest)"',
    ]);
  });

  test("DR-08.5 of a job that ran again the last attempt counts, so no new commit is needed", () => {
    const failedMacosJob = { ...macosJob, conclusion: "failure" };
    const secondAttempt = { run_attempt: 2 };
    expect(
      findUntestedSystems([failedMacosJob, windowsJob, { ...macosJob, ...secondAttempt }]),
    ).toEqual([]);
    expect(
      findUntestedSystems([macosJob, windowsJob, { ...failedMacosJob, ...secondAttempt }]),
    ).toEqual(['macOS: "rust (macos-latest)" is failure']);
  });
});

describe("Publish stable: the platform runs", () => {
  const passedRun: CommitRun = { id: 7, event: "push", status: "completed", conclusion: "success" };
  const runsWith = (changes: Record<string, CommitRun | null>) =>
    workflowsOfStable.map((workflow) => ({
      ...workflow,
      run: workflow.workflowName in changes ? changes[workflow.workflowName]! : passedRun,
    }));

  test("DR-08.10 a commit on which all of them have passed is not refused", () => {
    expect(findUnpassedWorkflows("main", runsWith({}))).toEqual([]);
  });

  test("DR-08.10 a workflow that has not run refuses, and says how to start it", () => {
    const problems = findUnpassedWorkflows(
      "main",
      runsWith({ Platforms: null, "Platforms server": null }),
    );
    expect(problems).toHaveLength(2);
    expect(problems[0]).toStartWith("Platforms: it has not run on this commit");
    expect(problems[0]).toContain("gh workflow run platforms.yml --ref main");
    expect(problems[1]).toContain("gh workflow run platforms-server.yml --ref main");
  });

  test("DR-08.10 a run that waits for a Mac refuses, and says that the release goes on by itself", () => {
    for (const status of ["queued", "in_progress", "waiting", "pending"]) {
      const [problem, ...others] = findUnpassedWorkflows(
        "main",
        runsWith({ Platforms: { ...passedRun, status, conclusion: null } }),
      );
      expect(others).toEqual([]);
      expect(problem).toStartWith(`Platforms: run 7 is ${status}.`);
      expect(problem).toContain("free Mac");
      expect(problem).toContain("starts again by itself");
    }
  });

  test("DR-08.10 a run that did not pass refuses, and says how to run it again", () => {
    for (const conclusion of ["failure", "cancelled", "timed_out", "skipped", "startup_failure"]) {
      const [problem] = findUnpassedWorkflows(
        "main",
        runsWith({ "Platforms server": { ...passedRun, id: 9, conclusion } }),
      );
      expect(problem).toStartWith(`Platforms server: run 9 is ${conclusion}.`);
      expect(problem).toContain("gh run rerun 9 --failed");
    }
  });
});

describe("Publish beta: the pre-release", () => {
  test("DR-04.2 a merged beta version without its tag is published as v0.1.0-beta.1", () => {
    expect(decidePublication("beta-publish", "0.1.0-beta.1", [])).toEqual({
      shouldAct: true,
      version: "0.1.0-beta.1",
      tagName: "v0.1.0-beta.1",
    });
  });

  test("DR-04.2 nothing is published for 0.0.0, a stable version or a beta already tagged", () => {
    expect(decidePublication("beta-publish", "0.0.0", [])).toEqual({
      shouldAct: false,
      reason: "No release has been prepared yet; run Prepare release",
    });
    expect(decidePublication("beta-publish", "0.1.0", [])).toEqual({
      shouldAct: false,
      reason: "0.1.0 is a stable version; beta-publish leaves it alone",
    });
    expect(decidePublication("beta-publish", "0.1.0-beta.1", ["v0.1.0-beta.1"])).toEqual({
      shouldAct: false,
      reason: "v0.1.0-beta.1 is already published",
    });
    expect(decidePublication("beta-publish", "next", [])).toEqual({
      shouldAct: false,
      reason: "next is not a version",
    });
  });

  test("DR-04.2 the pre-release body is the [Unreleased] section word for word", () => {
    const releaseBody = readReleaseBody(changelog, "0.1.0-beta.1");
    expect(releaseBody).toBe(unreleasedSection);
    expect(findReleaseBodyDifferences(releaseBody, `${unreleasedSection}\n`)).toEqual([]);
  });

  test("DR-04.2 a published body that differs from the section is reported line by line", () => {
    const publishedBody = unreleasedSection.replace("- DBML code mode.", "- DBML code.");
    expect(findReleaseBodyDifferences(unreleasedSection, publishedBody)).toEqual([
      'line 4: expected "- DBML code mode.", published "- DBML code."',
    ]);
    expect(findReleaseBodyDifferences(unreleasedSection, "### Added")).toHaveLength(7);
    expect(
      findReleaseBodyDifferences(unreleasedSection, `${unreleasedSection}\n\n- Extra line.`),
    ).toEqual([
      'line 9: expected "(no line)", published ""',
      'line 10: expected "(no line)", published "- Extra line."',
    ]);
  });

  test("DR-04.2 line ends and trailing spaces are not differences", () => {
    const publishedBody = `${unreleasedSection.replaceAll("\n", "  \r\n")}\r\n\r\n`;
    expect(findReleaseBodyDifferences(unreleasedSection, publishedBody)).toEqual([]);
  });
});

describe("Promote stable and Publish stable", () => {
  test("DR-04.3 an untagged stable version on develop is promoted, and on main published", () => {
    for (const publicationWorkflow of ["stable-promote", "stable-publish"] as const) {
      expect(decidePublication(publicationWorkflow, "0.1.0", ["v0.1.0-beta.1"])).toEqual({
        shouldAct: true,
        version: "0.1.0",
        tagName: "v0.1.0",
      });
    }
  });

  test("DR-04.3 the stable workflows leave 0.0.0, betas and tagged stables alone", () => {
    for (const publicationWorkflow of ["stable-promote", "stable-publish"] as const) {
      expect(decidePublication(publicationWorkflow, "0.0.0", []).shouldAct).toBe(false);
      expect(decidePublication(publicationWorkflow, "0.1.0-beta.1", [])).toEqual({
        shouldAct: false,
        reason: `0.1.0-beta.1 is a beta version; ${publicationWorkflow} leaves it alone`,
      });
      expect(decidePublication(publicationWorkflow, "0.1.0", ["v0.1.0"])).toEqual({
        shouldAct: false,
        reason: "v0.1.0 is already published",
      });
    }
  });

  test("DR-04.3 the promote pull request goes from develop into main", () => {
    expect(planPromotePullRequest("0.1.0", 4)).toEqual({
      title: "chore:[REL-4] promote 0.1.0 to main",
      base: "main",
      head: "develop",
    });
    expect(() => planPromotePullRequest("0.1.0-beta.2", 4)).toThrow(
      "0.1.0-beta.2 is a beta; only a stable version is promoted to main",
    );
    expect(() => planPromotePullRequest("next", 4)).toThrow("next is not a version");
  });

  test("DR-04.3 a run by hand is a dry run: it never publishes or opens a pull request", () => {
    expect(
      decidePublishRun({ eventName: "workflow_dispatch", ciConclusion: "", ciEvent: "" }),
    ).toEqual({
      isPublish: false,
      reason: "Dry run: started by workflow_dispatch, so nothing is published",
    });
  });
});

describe("Publish workflows: refusals", () => {
  test("DR-04.4 only a CI run that passed on a push publishes", () => {
    expect(
      decidePublishRun({ eventName: "workflow_run", ciConclusion: "success", ciEvent: "push" }),
    ).toEqual({ isPublish: true, reason: "CI passed on a push" });
  });

  test("DR-04.4 CI that failed, was cancelled or timed out never publishes", () => {
    for (const ciConclusion of ["failure", "cancelled", "timed_out", "skipped", ""]) {
      expect(
        decidePublishRun({ eventName: "workflow_run", ciConclusion, ciEvent: "push" }).isPublish,
      ).toBe(false);
    }
    expect(
      decidePublishRun({ eventName: "workflow_run", ciConclusion: "failure", ciEvent: "push" })
        .reason,
    ).toBe("CI on this commit is failure; nothing is published until CI passes");
  });

  test("DR-04.4 CI that passed on a pull request does not publish", () => {
    expect(
      decidePublishRun({
        eventName: "workflow_run",
        ciConclusion: "success",
        ciEvent: "pull_request",
      }),
    ).toEqual({
      isPublish: false,
      reason: "CI ran for pull_request, not a push; nothing is published",
    });
  });

  test("DR-04.4 an open code scanning alert, or alerts that cannot be read, hold the publish back", () => {
    expect(findCodeScanningBlockers([], null)).toEqual([]);
    expect(findCodeScanningBlockers(["#7 js/xss (high) in apps/web/src/main.ts"], null)).toEqual([
      "Code scanning alert open: #7 js/xss (high) in apps/web/src/main.ts",
    ]);
    expect(findCodeScanningBlockers([], "GitHub answered 500 for /code-scanning/alerts")).toEqual([
      "Code scanning alerts could not be read (GitHub answered 500 for /code-scanning/alerts); a release needs proof that none is open",
    ]);
  });
});
