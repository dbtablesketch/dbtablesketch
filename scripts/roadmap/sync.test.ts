import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { boardViews, projectReadme, statusUpdate } from "./board";
import { FakeGh } from "./fake-gh";
import { shouldRetry } from "./github";
import { buildRoadmap, type RoadmapIssue } from "./plan";
import { runSync } from "./sync";

/** The real plan with every feature not started, so ticking criteria never changes these tests. */
function notStartedRoadmap(): RoadmapIssue[] {
  return buildRoadmap().map((issue) =>
    issue.status === null ? issue : { ...issue, status: "Todo" },
  );
}

function setup(issues: RoadmapIssue[] = notStartedRoadmap()) {
  const folder = mkdtempSync(join(tmpdir(), "roadmap-sync-test-"));
  const fake = new FakeGh();
  const run = (dryRun: boolean, boardOnly: boolean, list: RoadmapIssue[]) =>
    runSync({
      gh: fake.run,
      statePath: join(folder, "state.json"),
      projectPath: join(folder, "project.json"),
      dryRun,
      boardOnly,
      pauseMilliseconds: 0,
      issues: list,
      log: () => {},
    });
  const sync = (dryRun = false, list = issues) => run(dryRun, false, list);
  const syncBoardOnly = (list = issues) => run(false, true, list);
  return { fake, sync, syncBoardOnly, issues };
}

describe("sync against a fake gh", () => {
  test("DR-07.3 running the sync twice in a row changes nothing the second time", () => {
    const { fake, sync, issues } = setup();
    const first = sync();
    expect(first.created).toBe(issues.length);
    expect(fake.issues).toHaveLength(issues.length);
    expect(fake.changes.length).toBeGreaterThan(issues.length);

    fake.changes = [];
    const second = sync();
    expect(second).toEqual({
      created: 0,
      updated: 0,
      total: issues.length,
      orphans: [],
      boardItemsAdded: 0,
      boardItemsRemoved: 0,
      boardItemsChanged: 0,
      closedButNotDone: [],
    });
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.3 the first run sets up labels, milestones, the board and every field", () => {
    const { fake, sync, issues } = setup();
    sync();
    expect(fake.labels.length).toBeGreaterThanOrEqual(20);
    expect(fake.milestones.length).toBeGreaterThanOrEqual(7);
    const fieldNames = fake.project?.fields.map((field) => field.name);
    expect(fieldNames).toContain("Area");
    expect(fieldNames).toContain("Target");
    expect(fieldNames).toContain("Reported");
    const issue = issues[0]!;
    expect(fake.fieldOf(1, "Status")).toBe("Todo");
    expect(fake.fieldOf(1, "Target")).toBe(issue.milestone);
  });

  test("DR-07.3 a changed issue is the only thing the next run updates", () => {
    const { fake, sync, issues } = setup();
    sync();
    fake.changes = [];
    const changed = issues.map((issue, index) =>
      index === 4 ? { ...issue, body: `${issue.body}\nMore.` } : issue,
    );
    const summary = sync(false, changed);
    expect(summary.updated).toBe(1);
    expect(fake.changes).toEqual(["issue edit #5"]);
  });

  test("DR-07.4 board Status follows the acceptance status, and the next run changes nothing", () => {
    const { fake, sync, issues } = setup();
    sync();
    expect(fake.fieldOf(1, "Status")).toBe(issues[0]?.status ?? "");
    fake.changes = [];
    const started = issues.map((issue, index) =>
      index === 0 ? { ...issue, status: "In Progress" } : issue,
    );
    expect(sync(false, started).boardItemsChanged).toBe(1);
    expect(fake.changes).toEqual(["item fields"]);
    expect(fake.fieldOf(1, "Status")).toBe("In Progress");

    fake.changes = [];
    expect(sync(false, started).boardItemsChanged).toBe(0);
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.4 a feature's Status set by hand is put back, a task keeps its own", () => {
    const { fake, sync, issues } = setup();
    sync();
    const taskNumber = issues.findIndex((issue) => issue.status === null && issue.isOnBoard) + 1;
    const task = issues[taskNumber - 1]!;
    const feature = issues[2]!;
    fake.setFieldByHand(3, "Status", "Done");
    fake.setFieldByHand(taskNumber, "Status", "Done");
    const moved = issues.map((issue) =>
      issue === task
        ? {
            ...issue,
            phase: "Phase 2",
            milestone: "0.3.0: Sharing, history, formats and code mode",
          }
        : issue,
    );
    sync(false, moved);
    expect(fake.fieldOf(3, "Status")).toBe(feature.status ?? "");
    expect(fake.fieldOf(taskNumber, "Target")).toBe(
      "0.3.0: Sharing, history, formats and code mode",
    );
    expect(fake.fieldOf(taskNumber, "Status")).toBe("Done");

    fake.changes = [];
    sync(false, moved);
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.3 a missing field option is added without losing other values, then nothing changes", () => {
    const { fake, sync, issues } = setup();
    sync();
    const stable = "1.0.0: Stable release";
    const lastTarget = issues.at(-1)?.milestone ?? "";
    const featureNumber = issues.findIndex((issue) => issue.milestone === stable) + 1;
    expect(featureNumber).toBeGreaterThan(0);
    const otherTarget = fake.fieldOf(1, "Target");
    fake.removeOptionByHand("Target", stable);
    expect(fake.fieldOf(featureNumber, "Target")).toBeUndefined();

    fake.changes = [];
    sync();
    expect(fake.changes[0]).toBe("field options Target");
    expect(fake.fieldOf(featureNumber, "Target")).toBe(stable);
    expect(fake.fieldOf(1, "Target")).toBe(otherTarget);
    expect(fake.fieldOf(issues.length, "Target")).toBe(lastTarget);

    fake.changes = [];
    sync();
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.3 a closed issue the plan does not mark Done is reported, never reopened", () => {
    const { fake, sync, issues } = setup();
    sync();
    fake.closeByHand(1);
    fake.changes = [];
    const summary = sync();
    expect(summary.closedButNotDone).toEqual([issues[0]!.key]);
    expect(fake.issues[0]?.isClosed).toBe(true);
    expect(fake.changes).toEqual([]);
  });

  test("a dry run changes nothing", () => {
    const { fake, sync, issues } = setup();
    sync(true);
    expect(fake.changes).toEqual([]);
    expect(fake.issues).toEqual([]);

    sync();
    fake.changes = [];
    const started = issues.map((issue, index) =>
      index === 0 ? { ...issue, status: "In Progress" } : issue,
    );
    expect(sync(true, started).boardItemsChanged).toBe(1);
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.5 the board is public, linked, and has the texts, views and status update of board.ts", () => {
    const { fake, sync } = setup();
    sync();
    const project = fake.project!;
    expect(project.public).toBe(true);
    expect(project.repositories).toEqual(["dbtablesketch/dbtablesketch"]);
    expect(project.readme).toBe(projectReadme);
    expect(project.views.map((view) => view.name)).toEqual(boardViews.map((view) => view.name));
    expect(project.statusUpdates).toEqual([statusUpdate]);
  });

  test("DR-07.5 a view changed by hand is made again with the ones after it, in the same order", () => {
    const { fake, sync } = setup();
    sync();
    fake.project!.views[3]!.filter = "label:bug";
    fake.changes = [];
    sync();
    expect(fake.changes).toEqual([
      "view create Bugs and requests",
      "view create Shipped",
      "view delete",
      "view delete",
    ]);
    expect(fake.project!.views.map((view) => view.name)).toEqual(
      boardViews.map((view) => view.name),
    );
    fake.changes = [];
    sync();
    expect(fake.changes).toEqual([]);
  });

  test("DR-07.5 parts are never on the board: their workflow goes first, and one added by hand too", () => {
    const { fake, sync } = setup();
    sync();
    expect(fake.project!.workflows.map((workflow) => workflow.name)).toEqual(["Item closed"]);
    const part = fake.addIssueByHand(["part"]);
    sync();
    expect(fake.isOnBoard(part)).toBe(false);
    fake.addItemByHand(part);
    expect(sync().boardItemsRemoved).toBe(1);
    expect(fake.isOnBoard(part)).toBe(false);
  });

  test("DR-07.5 open issues and reports from people are added, and keep what a person sets", () => {
    const { fake, sync } = setup();
    sync();
    const bug = fake.addIssueByHand(["bug", "area: canvas"]);
    const closedRequest = fake.addIssueByHand(["enhancement"], true);
    const openTask = fake.addIssueByHand([]);
    const closedTask = fake.addIssueByHand([], true);
    expect(sync().boardItemsAdded).toBe(3);
    expect(fake.fieldOf(bug, "Status")).toBe("Todo");
    expect(fake.fieldOf(bug, "Area")).toBe("Canvas editor");
    expect(fake.fieldOf(bug, "Reported")).toBe("2027-01-02");
    expect(fake.fieldOf(closedRequest, "Status")).toBe("Done");
    expect(fake.isOnBoard(openTask)).toBe(true);
    expect(fake.isOnBoard(closedTask)).toBe(false);

    fake.setFieldByHand(bug, "Status", "In Progress");
    fake.setFieldByHand(bug, "Area", "Code mode");
    fake.changes = [];
    sync();
    expect(fake.changes).toEqual([]);
    fake.closeByHand(bug);
    sync();
    expect(fake.fieldOf(bug, "Status")).toBe("Done");
  });

  test("a run for the board alone changes no issue", () => {
    const { fake, sync, issues, syncBoardOnly } = setup();
    sync();
    fake.changes = [];
    const changed = issues.map((issue, index) =>
      index === 1 ? { ...issue, title: "Renamed", status: "Done" } : issue,
    );
    syncBoardOnly(changed);
    expect(fake.changes).toEqual(["item fields"]);
    expect(fake.fieldOf(2, "Status")).toBe("Done");
  });

  test("DR-07.4 a dropped feature is not added to the board", () => {
    const roadmap = notStartedRoadmap().map((issue, index) =>
      index === 0 ? { ...issue, status: null, isOnBoard: false } : issue,
    );
    const { fake, sync } = setup(roadmap);
    sync();
    expect(fake.isOnBoard(1)).toBe(false);
    expect(fake.isOnBoard(2)).toBe(true);
  });

  test("DR-07.3 a renamed milestone is renamed on GitHub, not made a second time", () => {
    const { fake, sync } = setup();
    fake.milestones = [{ number: 1, title: "0.1.0: Static mode editor", description: "" }];
    sync();
    expect(fake.milestones[0]?.title).toBe("0.1.0: Browser");
    expect(fake.milestones).toHaveLength(7);
  });

  test("a rate limit stops the sync, and only a moment's failure is tried again", () => {
    expect(shouldRetry("You have exceeded a secondary rate limit")).toBe(false);
    expect(shouldRetry("API rate limit exceeded (HTTP 403)")).toBe(false);
    expect(shouldRetry("HTTP 502: Bad Gateway")).toBe(true);
    expect(shouldRetry("Could not resolve to a node")).toBe(false);
  });
});
