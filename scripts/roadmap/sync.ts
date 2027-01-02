// Syncs the roadmap to GitHub: labels, milestones, one issue per roadmap item (plan.ts) and the
// project board (sync-board.ts). Safe to run again: issue numbers are kept in
// roadmap-issue-numbers.json, the board is read once per run, and only what changed is updated.
//
//     bun scripts/roadmap/sync.ts            # sync everything
//     bun scripts/roadmap/sync.ts --dry-run  # print what would change
//     bun scripts/roadmap/sync.ts --board    # only the board; issues keep their text
//
// Every GitHub call goes through one `gh` runner, so tests can replace it with a fake
// (fake-gh.ts) and prove that a second run changes nothing (DR-07.3).
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { areas, boardStatusForAcceptance, milestones, repository, typeLabels } from "./config";
import { type GhRunner, realGh } from "./github";
import { buildRoadmap, type RoadmapIssue } from "./plan";
import { type BoardSyncSummary, type RepositoryIssue, syncBoard } from "./sync-board";

export type SyncOptions = {
  gh: GhRunner;
  statePath: string;
  projectPath: string;
  dryRun: boolean;
  /** Leaves labels, milestones and issue texts as they are, for a quick run. */
  boardOnly: boolean;
  pauseMilliseconds: number;
  issues: RoadmapIssue[];
  log: (line: string) => void;
};

export type SyncSummary = BoardSyncSummary & {
  created: number;
  updated: number;
  total: number;
  orphans: string[];
  /** Roadmap keys whose issue is closed although the plan does not say Done. */
  closedButNotDone: string[];
};

type IssueState = { number: number; hash?: string };

function readJson<T>(path: string, fallback: T): T {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : fallback;
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function hashOf(...parts: string[]): string {
  return createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 16);
}

/** Runs the whole sync with the given options and returns what it did. */
export function runSync(options: SyncOptions): SyncSummary {
  const { gh, dryRun, log } = options;
  const pause = () => {
    if (options.pauseMilliseconds > 0) {
      Bun.sleepSync(options.pauseMilliseconds);
    }
  };

  function syncLabels(): void {
    const existing = JSON.parse(
      gh([
        "label",
        "list",
        "--repo",
        repository,
        "--limit",
        "300",
        "--json",
        "name,color,description",
      ]),
    ) as { name: string; color: string; description: string }[];
    const wanted = [
      ...typeLabels,
      ...areas.map((area) => ({
        name: area.label,
        color: area.color,
        description: `Roadmap area: ${area.name}`,
      })),
    ];
    for (const label of wanted) {
      const current = existing.find((candidate) => candidate.name === label.name);
      if (
        current &&
        current.color.toLowerCase() === label.color &&
        current.description === label.description
      ) {
        continue;
      }
      log(`${current ? "update" : "create"} label: ${label.name}`);
      if (!dryRun) {
        gh([
          "label",
          "create",
          label.name,
          "--repo",
          repository,
          "--color",
          label.color,
          "--description",
          label.description,
          "--force",
        ]);
      }
    }
  }

  function syncMilestones(): void {
    const existing = JSON.parse(
      gh(["api", `repos/${repository}/milestones?state=all&per_page=100`]),
    ) as { number: number; title: string; description: string | null }[];
    for (const milestone of milestones) {
      const current =
        existing.find((candidate) => candidate.title === milestone.title) ??
        existing.find((candidate) => candidate.title === milestone.formerTitle);
      if (
        current &&
        current.title === milestone.title &&
        current.description === milestone.description
      ) {
        continue;
      }
      log(`${current ? "update" : "create"} milestone: ${milestone.title}`);
      if (dryRun) {
        continue;
      }
      if (current) {
        gh([
          "api",
          "--method",
          "PATCH",
          `repos/${repository}/milestones/${current.number}`,
          "-f",
          `title=${milestone.title}`,
          "-f",
          `description=${milestone.description}`,
        ]);
      } else {
        gh([
          "api",
          "--method",
          "POST",
          `repos/${repository}/milestones`,
          "-f",
          `title=${milestone.title}`,
          "-f",
          `description=${milestone.description}`,
        ]);
      }
    }
  }

  /** Every issue of the repository, open and closed, newest first. */
  function readRepositoryIssues(): RepositoryIssue[] {
    return JSON.parse(
      gh([
        "issue",
        "list",
        "--repo",
        repository,
        "--state",
        "all",
        "--limit",
        "10000",
        "--json",
        "id,number,state,createdAt,labels,milestone",
      ]),
    ) as RepositoryIssue[];
  }

  /** Roadmap keys whose issue is closed although its wanted Status is not Done. */
  function closedButNotDone(
    state: Record<string, IssueState>,
    repositoryIssues: RepositoryIssue[],
  ): string[] {
    const closedNumbers = new Set(
      repositoryIssues.filter((issue) => issue.state === "CLOSED").map((issue) => issue.number),
    );
    return options.issues
      .filter((issue) => {
        const number = state[issue.key]?.number;
        return (
          number !== undefined &&
          closedNumbers.has(number) &&
          issue.status !== null &&
          issue.status !== boardStatusForAcceptance.Accepted
        );
      })
      .map((issue) => issue.key);
  }

  function syncIssues(): {
    state: Record<string, IssueState>;
    created: number;
    updated: number;
  } {
    const state = readJson<Record<string, IssueState>>(options.statePath, {});
    const bodyPath = join(tmpdir(), `roadmap-body-${process.pid}.md`);
    let created = 0;
    let updated = 0;
    for (const issue of options.boardOnly ? [] : options.issues) {
      const hash = hashOf(issue.title, issue.body, issue.labels.join(","), issue.milestone);
      const current = state[issue.key];
      if (!current) {
        log(`create issue: ${issue.title}`);
        if (dryRun) {
          continue;
        }
        writeFileSync(bodyPath, issue.body);
        const url = gh([
          "issue",
          "create",
          "--repo",
          repository,
          "--title",
          issue.title,
          "--body-file",
          bodyPath,
          "--milestone",
          issue.milestone,
          ...issue.labels.flatMap((label) => ["--label", label]),
        ]);
        state[issue.key] = { number: Number(url.split("/").pop()), hash };
        writeJson(options.statePath, state);
        created += 1;
        pause();
      } else if (current.hash !== hash) {
        log(`update issue #${current.number}: ${issue.title}`);
        if (dryRun) {
          continue;
        }
        writeFileSync(bodyPath, issue.body);
        gh([
          "issue",
          "edit",
          String(current.number),
          "--repo",
          repository,
          "--title",
          issue.title,
          "--body-file",
          bodyPath,
          "--milestone",
          issue.milestone,
          ...issue.labels.flatMap((label) => ["--add-label", label]),
        ]);
        current.hash = hash;
        writeJson(options.statePath, state);
        updated += 1;
        pause();
      }
    }
    log(`issues: ${created} created, ${updated} updated, ${options.issues.length} in the roadmap`);
    return { state, created, updated };
  }

  if (!options.boardOnly) {
    syncLabels();
    syncMilestones();
  }
  const { state, created, updated } = syncIssues();
  const repositoryIssues = readRepositoryIssues();
  const roadmap = options.issues.flatMap((issue) => {
    const number = state[issue.key]?.number;
    return number === undefined ? [] : [{ number, issue }];
  });
  const boardSummary = syncBoard(
    { gh, projectPath: options.projectPath, dryRun, pause, log },
    roadmap,
    repositoryIssues,
  );
  log(
    `board${dryRun ? " (dry run)" : ""}: ${boardSummary.boardItemsAdded} items added, ${boardSummary.boardItemsRemoved} removed, ${boardSummary.boardItemsChanged} changed`,
  );
  const closed = closedButNotDone(state, repositoryIssues);
  if (closed.length > 0) {
    log(`closed although the plan does not say Done (reopen by hand): ${closed.join(", ")}`);
  }
  const known = new Set(options.issues.map((issue) => issue.key));
  const orphans = Object.keys(state).filter((key) => !known.has(key));
  if (orphans.length > 0) {
    log(`not in the plan any more (close or re-plan by hand): ${orphans.join(", ")}`);
  }
  return {
    created,
    updated,
    total: options.issues.length,
    orphans,
    ...boardSummary,
    closedButNotDone: closed,
  };
}

if (import.meta.main) {
  runSync({
    gh: realGh,
    statePath: join(import.meta.dir, "roadmap-issue-numbers.json"),
    projectPath: join(import.meta.dir, "roadmap-project.json"),
    dryRun: process.argv.includes("--dry-run"),
    boardOnly: process.argv.includes("--board"),
    pauseMilliseconds: 2000,
    issues: buildRoadmap(),
    log: (line) => console.log(line),
  });
}
