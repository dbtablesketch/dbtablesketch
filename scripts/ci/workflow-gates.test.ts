import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { areasFor } from "./changes";
import { failedJobs, macosCheckName } from "./gate";
import {
  readWorkflows,
  sourceCheckScript,
  type Step,
  type Workflow,
  workflowProblems,
} from "./workflow-gates";

const workflowsFolder = join(import.meta.dir, "..", "..", ".github", "workflows");
const workflows = readWorkflows(workflowsFolder);
const ciWorkflow = workflows.find(([file]) => file === "ci.yml")?.[1] as Workflow & {
  jobs: Record<
    string,
    {
      name?: string;
      "runs-on"?: string;
      strategy?: { matrix?: { os?: string[] } };
      steps?: { if?: string; run?: string; uses?: string; env?: Record<string, string> }[];
    }
  >;
};

const goodWorkflow: Workflow = {
  on: { pull_request: {}, push: { branches: ["develop"] } },
  jobs: {
    build: { "runs-on": "ubuntu-latest" },
    passed: { if: "always()", needs: ["build"] },
  },
};

describe("workflow gates", () => {
  test("DR-02.3 every workflow in the repository follows the gate rules", () => {
    expect(workflows.length).toBeGreaterThan(0);
    const problems = workflows.flatMap(([file, workflow]) => workflowProblems(file, workflow));
    expect(problems).toEqual([]);
  });

  test("DR-02.3 a well-formed workflow has no problems", () => {
    expect(workflowProblems("good.yml", goodWorkflow)).toEqual([]);
  });

  test("DR-02.3 a path-filtered trigger fails", () => {
    const workflow = { ...goodWorkflow, on: { pull_request: { paths: ["crates/**"] } } };
    expect(workflowProblems("paths.yml", workflow)).toEqual([
      "paths.yml: the pull_request trigger filters by path; use a changes job instead",
    ]);
    const ignored = { ...goodWorkflow, on: { push: { "paths-ignore": ["docs/**"] } } };
    expect(workflowProblems("ignore.yml", ignored)).toHaveLength(1);
  });

  test("DR-02.3 a missing gate fails", () => {
    const workflow = { on: {}, jobs: { build: {} } };
    expect(workflowProblems("nogate.yml", workflow)).toEqual(['nogate.yml: no "passed" gate job']);
  });

  test("DR-02.3 a job the gate does not wait for fails", () => {
    const workflow = {
      ...goodWorkflow,
      jobs: { ...goodWorkflow.jobs, lint: {}, passed: { if: "always()", needs: ["build"] } },
    };
    expect(workflowProblems("missing.yml", workflow)).toEqual([
      'missing.yml: the passed gate does not wait for job "lint"',
    ]);
  });

  test("DR-02.3 a gate that does not always run fails", () => {
    const workflow = {
      ...goodWorkflow,
      jobs: { ...goodWorkflow.jobs, passed: { needs: ["build"] } },
    };
    expect(workflowProblems("noalways.yml", workflow)).toEqual([
      "noalways.yml: the passed gate must run with if: always()",
    ]);
  });
});

describe("workflows that another run starts", () => {
  const startedWorkflowFiles = ["beta-publish.yml", "stable-promote.yml", "stable-publish.yml"];

  /** A started workflow of the repository, as a copy whose first job a test can change. */
  function startedWorkflow(file = "beta-publish.yml") {
    const workflow = structuredClone(workflows.find(([name]) => name === file)?.[1]);
    const job = Object.values(workflow?.jobs ?? {})[0];
    const steps = job?.steps as Step[] | undefined;
    if (workflow === undefined || job === undefined || steps === undefined) {
      throw new Error(`${file} has no first job with steps`);
    }
    return { workflow, job, steps };
  }

  /** What the source step answers, run as the workflow runs it. */
  function askSource(variables: Record<string, string>): Record<string, string> {
    const folder = mkdtempSync(join(tmpdir(), "source-step-"));
    try {
      const outputFile = join(folder, "output");
      const result = spawnSync("bash", ["-eo", "pipefail", "-c", sourceCheckScript], {
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          GITHUB_OUTPUT: outputFile,
          GITHUB_REPOSITORY: "dbtablesketch/dbtablesketch",
          PUBLISHING_EVENTS: "push",
          OWN_REVISION: "own",
          RUN_REVISION: "started",
          RUN_EVENT: "",
          RUN_REPOSITORY: "",
          ...variables,
        },
      });
      expect(result.status).toBe(0);
      const lines = readFileSync(outputFile, "utf8").trim().split("\n");
      return Object.fromEntries(lines.map((line) => line.split("=") as [string, string]));
    } finally {
      rmSync(folder, { recursive: true });
    }
  }

  test("DR-04.5 the release workflows ask where the run came from in their first step", () => {
    for (const file of startedWorkflowFiles) {
      const { workflow, steps } = startedWorkflow(file);
      expect(workflowProblems(file, workflow)).toEqual([]);
      expect(steps[0]?.id, file).toBe("source");
      expect(steps[0]?.run, file).toBe(sourceCheckScript);
      // Each later step waits for the answer, by itself or through the decision, which is then empty.
      for (const step of steps.slice(1)) {
        expect(String(step.if), file).toMatch(
          /steps\.(source\.outputs\.is_ours|decision\.outputs\.should_act) == 'true'/,
        );
      }
    }
  });

  test("DR-04.5 only a push to this repository, or a run by hand, has a commit to work on", () => {
    const ourRun = {
      EVENT_NAME: "workflow_run",
      RUN_EVENT: "push",
      RUN_REPOSITORY: "dbtablesketch/dbtablesketch",
    };
    const nothing = { is_ours: "false", revision: "" };
    expect(askSource(ourRun)).toEqual({ is_ours: "true", revision: "started" });
    expect(askSource({ EVENT_NAME: "workflow_dispatch" })).toEqual({
      is_ours: "true",
      revision: "own",
    });
    expect(askSource({ ...ourRun, RUN_EVENT: "pull_request" })).toEqual(nothing);
    expect(askSource({ ...ourRun, RUN_EVENT: "workflow_dispatch" })).toEqual(nothing);
    expect(askSource({ ...ourRun, RUN_EVENT: "" })).toEqual(nothing);
    expect(askSource({ ...ourRun, RUN_REPOSITORY: "someone/dbtablesketch" })).toEqual(nothing);
    expect(askSource({ ...ourRun, RUN_REPOSITORY: "" })).toEqual(nothing);
    expect(askSource({ ...ourRun, EVENT_NAME: "pull_request" })).toEqual(nothing);
  });

  test("DR-04.5 a checkout of the run's commit before the source step fails", () => {
    const problem =
      'started.yml: job "publish" checks out a commit before the source step has said that it is ours';

    const withoutStep = startedWorkflow();
    withoutStep.steps.shift();
    expect(workflowProblems("started.yml", withoutStep.workflow)).toContain(problem);

    const afterCheckout = startedWorkflow();
    afterCheckout.job.steps = [
      ...afterCheckout.steps.slice(1, 2),
      ...afterCheckout.steps.slice(0, 1),
      ...afterCheckout.steps.slice(2),
    ];
    expect(workflowProblems("started.yml", afterCheckout.workflow)).toContain(problem);

    const withoutCondition = startedWorkflow();
    delete withoutCondition.steps[1]?.if;
    expect(workflowProblems("started.yml", withoutCondition.workflow)).toContain(problem);

    const withAnotherCheck = startedWorkflow();
    Object.assign(withAnotherCheck.steps[0] ?? {}, { run: 'echo "is_ours=true"' });
    expect(workflowProblems("started.yml", withAnotherCheck.workflow)).toContain(problem);

    const withAnotherEvent = startedWorkflow();
    Object.assign(withAnotherEvent.steps[0]?.env ?? {}, { PUBLISHING_EVENTS: "push pull_request" });
    expect(workflowProblems("started.yml", withAnotherEvent.workflow)).toContain(problem);
  });

  test("DR-04.5 the run's commit reaches scripts and called workflows only from the source step", () => {
    const { workflow } = startedWorkflow();
    Object.assign(workflow.jobs?.release ?? {}, {
      with: { revision: "${{ github.event.workflow_run.head_sha }}" },
    });
    expect(workflowProblems("started.yml", workflow)).toEqual([
      'started.yml: job "release" reads the commit from the event; use the source step\'s revision',
    ]);
  });

  test("DR-04.5 a value in a shell line fails, in every workflow", () => {
    const workflow: Workflow = {
      ...goodWorkflow,
      jobs: {
        ...goodWorkflow.jobs,
        build: { steps: [{ run: 'echo "${{ github.head_ref }}"' }] },
      },
    };
    expect(workflowProblems("shell.yml", workflow)).toEqual([
      'shell.yml: job "build" puts a value into a shell line; use env instead',
    ]);
  });
});

describe("ci.yml", () => {
  test("DR-02.1 no job can be skipped: only the gate has a job-level if", () => {
    const withIf = Object.entries(ciWorkflow.jobs)
      .filter(([, job]) => "if" in job)
      .map(([name]) => name);
    expect(withIf).toEqual(["passed"]);
  });

  test("DR-02.1 area jobs run as no-ops when their area did not change", () => {
    for (const [job, area] of [
      ["rust", "rust"],
      ["rust-tests", "rust"],
      ["js", "js"],
      ["e2e", "js"],
      ["offline-app", "js"],
      ["performance", "canvas"],
      ["sql", "js"],
      ["server-postgres", "rust"],
    ] as const) {
      const steps = ciWorkflow.jobs[job]?.steps ?? [];
      const noOps = steps.filter((step) => step.if === `needs.changes.outputs.${area} != 'true'`);
      expect(noOps).toHaveLength(1);
      expect(noOps[0]?.run).toStartWith("echo ");
      const real = steps.filter((step) => step !== noOps[0]);
      for (const step of real) {
        expect(step.if ?? "").toContain(`needs.changes.outputs.${area} == 'true'`);
      }
    }
    expect(ciWorkflow.jobs.rust?.["runs-on"]).toContain("'ubuntu-latest'");
  });

  test("DR-02.1 DR-08.5 the Windows and macOS jobs always test on main, and are no-ops elsewhere", () => {
    const desktopJob = ciWorkflow.jobs["rust-desktop"] as {
      "runs-on"?: string;
      env?: Record<string, string>;
      steps?: { if?: string; run?: string }[];
    };
    const changesJob = ciWorkflow.jobs.changes as { outputs?: Record<string, string> };
    expect(changesJob.outputs?.desktop).toBe("${{ github.ref == 'refs/heads/main' }}");
    expect(desktopJob.env?.RUNS_ON_DESKTOP).toBe("${{ needs.changes.outputs.desktop }}");
    expect(desktopJob["runs-on"]).toBe(
      "${{ needs.changes.outputs.desktop == 'true' && matrix.os || 'ubuntu-latest' }}",
    );
    const [noOp, ...real] = desktopJob.steps ?? [];
    expect(noOp?.if).toBe("env.RUNS_ON_DESKTOP != 'true'");
    expect(noOp?.run).toStartWith("echo ");
    expect(real.length).toBeGreaterThan(0);
    for (const step of real) {
      expect(step.if).toBe("env.RUNS_ON_DESKTOP == 'true'");
    }
  });

  test("PG-18.1 the offline app job tests two versions, and every other run blocks service workers", () => {
    const runs = (ciWorkflow.jobs["offline-app"]?.steps ?? []).map((step) => step.run ?? "");
    const buildPosition = runs.indexOf("bun run build:offline-versions");
    expect(buildPosition).toBeGreaterThanOrEqual(0);
    expect(runs.indexOf("bun run test:offline")).toBeGreaterThan(buildPosition);
    const repositoryFolder = join(import.meta.dir, "..", "..");
    for (const [configFile, serviceWorkers] of [
      ["apps/web/playwright.offline.config.ts", "allow"],
      ["apps/web/playwright.config.ts", "block"],
      ["apps/web/playwright.docker.config.ts", "block"],
      ["apps/web/playwright.performance.config.ts", "block"],
      ["apps/web/playwright.server.config.ts", "block"],
      ["website/playwright.config.ts", "block"],
    ] as const) {
      const config = readFileSync(join(repositoryFolder, configFile), "utf8");
      expect(config, configFile).toContain(`serviceWorkers: "${serviceWorkers}"`);
    }
  });

  test("DR-02.1 the server e2e jobs run on Rust or JavaScript changes and are no-ops otherwise", () => {
    for (const jobName of ["server-e2e-build", "server-e2e"]) {
      const steps = ciWorkflow.jobs[jobName]?.steps ?? [];
      const noOps = steps.filter(
        (step) =>
          step.if === "needs.changes.outputs.rust != 'true' && needs.changes.outputs.js != 'true'",
      );
      expect(noOps, jobName).toHaveLength(1);
      expect(noOps[0]?.run).toStartWith("echo ");
      const real = steps.filter((step) => step !== noOps[0]);
      expect(real.length, jobName).toBeGreaterThan(0);
      for (const step of real) {
        expect(step.if ?? "", jobName).toContain(
          "needs.changes.outputs.rust == 'true' || needs.changes.outputs.js == 'true'",
        );
      }
    }
  });

  test("DR-02.1 the server e2e shards test the one server that was built, and compile nothing", () => {
    const job = ciWorkflow.jobs["server-e2e"] as {
      needs?: string[];
      strategy?: { matrix?: { shard?: string[] } };
      steps?: { run?: string; with?: Record<string, unknown> }[];
    };
    expect(job.needs).toContain("server-e2e-build");
    const shards = job.strategy?.matrix?.shard ?? [];
    expect(shards).toEqual(shards.map((_, index) => `${index + 1}/${shards.length}`));
    expect(shards.length).toBeGreaterThan(1);
    const steps = job.steps ?? [];
    const runs = steps.map((step) => step.run ?? "");
    expect(runs).toContain("bun run test:server-e2e --shard=${{ matrix.shard }}");
    expect(runs.some((run) => /\bcargo\b|build:server/.test(run))).toBe(false);
    expect(steps.some((step) => step.with?.name === "server-build")).toBe(true);
    // An artifact's name is taken once in a run, so each shard's report has the shard in its name.
    expect(
      steps.some((step) => step.with?.name === "junit-server-e2e-${{ strategy.job-index }}"),
    ).toBe(true);
  });

  test("DR-02.1 the changes job maps files to areas", () => {
    expect(areasFor(["docs/plans/PROGRESS.md"])).toEqual({
      rust: false,
      js: false,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["crates/dbtablesketch-core/src/lib.rs"])).toEqual({
      rust: true,
      js: true,
      website: true,
      canvas: true,
      docker: true,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["crates/dbtablesketch-core-harness/src/main.rs"])).toEqual({
      rust: true,
      js: false,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["scripts/ci/gate.ts"])).toEqual({
      rust: false,
      js: true,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["apps/web/src/lib/features/docs/docs-page.svelte"]).canvas).toBe(true);
    expect(areasFor(["apps/web/src/lib/features/diagram-pdf/draw-page.ts"]).canvas).toBe(true);
    for (const pictureFile of [
      "thumbnails/thumbnail-uploader.ts",
      "sharing/share-image-scale.ts",
    ]) {
      expect(areasFor([`apps/web/src/lib/features/${pictureFile}`]).canvas).toBe(true);
    }
    expect(areasFor(["apps/web/src/lib/features/sharing/embed-code.ts"]).canvas).toBe(false);
    expect(areasFor([".github/dependabot.yml"])).toEqual({
      rust: false,
      js: true,
      website: false,
      canvas: false,
      docker: false,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor(["Cargo.lock", "bun.lock"])).toEqual({
      rust: true,
      js: true,
      website: true,
      canvas: true,
      docker: true,
      dockerRelease: false,
      binaryRelease: false,
    });
    expect(areasFor([".github/workflows/ci.yml"])).toEqual({
      rust: true,
      js: true,
      website: true,
      canvas: true,
      docker: true,
      dockerRelease: false,
      binaryRelease: false,
    });
    for (const file of [
      ".github/workflows/docker.yml",
      ".github/workflows/beta-publish.yml",
      ".github/workflows/stable-publish.yml",
      "Dockerfile",
      ".dockerignore",
      "scripts/release/docker-tags.ts",
      "scripts/ci/docker-image-checks.ts",
    ]) {
      expect(areasFor([file]).dockerRelease, file).toBe(true);
    }
    expect(areasFor(["crates/dbtablesketch-server/src/main.rs"]).dockerRelease).toBe(false);
    expect(areasFor([".github/workflows/release.yml"]).dockerRelease).toBe(false);
    for (const file of ["scripts/ci/docker-image-size.ts", "performance-budgets.json"]) {
      expect(areasFor([file]).docker, file).toBe(true);
    }
  });

  test("DR-05.9 only release.yml and its scripts build the release binaries on a pull request", () => {
    for (const file of [
      ".github/workflows/release.yml",
      "scripts/release/release-assets.ts",
      "scripts/release/reference-files.ts",
      "scripts/release/smoke-test-binary.ts",
      "scripts/release/schemas/release-manifest.schema.json",
    ]) {
      expect(areasFor([file]).binaryRelease, file).toBe(true);
    }
    for (const file of [
      ".github/workflows/ci.yml",
      ".github/workflows/docker.yml",
      "crates/dbtablesketch-server/src/main.rs",
      "scripts/release/docker-tags.ts",
      "scripts/release/release-assets.test.ts",
    ]) {
      expect(areasFor([file]).binaryRelease, file).toBe(false);
    }
  });

  test("CR-03.13 the generated protocol types, their check and the cargo config run the Rust job", () => {
    for (const file of [
      "packages/core-protocol/src/generated/Diagram.ts",
      "scripts/ci/generated-protocol-types.ts",
      ".cargo/config.toml",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
    }
    expect(areasFor(["scripts/ci/generated-protocol-types.ts"]).js).toBe(true);
    const runs = (ciWorkflow.jobs.rust?.steps ?? []).map((step) => step.run ?? "");
    expect(runs.some((run) => run.includes("bun scripts/ci/generated-protocol-types.ts"))).toBe(
      true,
    );
  });

  test("AL-03.1 the patch contract and its check run the Rust job, which makes it again", () => {
    for (const file of [
      "packages/core-protocol/schema-patch-contract.json",
      "scripts/ci/schema-patch-contract.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    const runs = (ciWorkflow.jobs.rust?.steps ?? []).map((step) => step.run ?? "");
    expect(runs.some((run) => run.includes("bun scripts/ci/schema-patch-contract.ts"))).toBe(true);
  });

  test("AL-03.5 the patches of the last stable release are checked in the Rust job", () => {
    for (const file of [
      "packages/core-protocol/fixtures/schema-patch/valid/table.add.json",
      "scripts/ci/stable-patch-fixtures.ts",
      "scripts/ci/stable-release.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    const runs = (ciWorkflow.jobs.rust?.steps ?? []).map((step) => step.run ?? "");
    expect(runs).toContain("bun scripts/ci/stable-patch-fixtures.ts");
  });

  test("AP-11.3 AP-11.4 the API's description is held to the answers and to the last stable release", () => {
    for (const file of [
      "crates/dbtablesketch-server/openapi/v1.json",
      "scripts/ci/openapi-breaks.ts",
      "scripts/ci/openapi-codes-met.ts",
      "scripts/ci/openapi-description.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
    }
    const runsOf = (jobName: string) =>
      (ciWorkflow.jobs[jobName]?.steps ?? []).map((step) => step.run ?? "");
    expect(runsOf("rust")).toContain("bun scripts/ci/openapi-breaks.ts");
    const runs = runsOf("rust-tests");
    // The tests write the codes they get before the check reads them, from the same file.
    const recordFile = "$RUNNER_TEMP/v1-codes.txt";
    const testsAt = runs.findIndex((run) => run.includes("cargo nextest run"));
    const checkAt = runs.indexOf(`bun scripts/ci/openapi-codes-met.ts "${recordFile}"`);
    expect(runs[testsAt]).toContain(`export DBTABLESKETCH_V1_CODE_RECORD="${recordFile}"`);
    expect(checkAt).toBeGreaterThan(testsAt);
  });

  test("MC-07.4 the codes the agent's tools list are held to the answers of the tests", () => {
    for (const file of [
      "crates/dbtablesketch-server/mcp/tools.json",
      "scripts/ci/mcp-codes-met.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
    }
    const runs = (ciWorkflow.jobs["rust-tests"]?.steps ?? []).map((step) => step.run ?? "");
    const recordFile = "$RUNNER_TEMP/mcp-codes.txt";
    const testsAt = runs.findIndex((run) => run.includes("cargo nextest run"));
    const checkAt = runs.indexOf(`bun scripts/ci/mcp-codes-met.ts "${recordFile}"`);
    expect(runs[testsAt]).toContain(`export DBTABLESKETCH_MCP_CODE_RECORD="${recordFile}"`);
    expect(checkAt).toBeGreaterThan(testsAt);
  });

  test("DR-08.2 the pages with the backup's commands and their check run the image job", () => {
    for (const file of [
      "docs/wiki/self-hosting/backup-and-upgrade.md",
      "docs/wiki/self-hosting/database.md",
      "docs/wiki/self-hosting/docker.md",
      "scripts/ci/backup-page.ts",
      "scripts/release/release-upgrades.ts",
      "scripts/release/missing-fields.ts",
      "scripts/release/release-files.ts",
    ]) {
      expect(areasFor([file]).docker, file).toBe(true);
    }
    expect(areasFor(["docs/wiki/self-hosting/email.md"]).docker).toBe(false);
  });

  test("NV-12.1 what makes the file of the user docs runs the app's jobs and the image job", () => {
    expect(areasFor(["scripts/user-docs-file.ts"]).js).toBe(true);
    expect(areasFor(["scripts/user-docs-file.ts"]).docker).toBe(true);
  });

  test("DR-08.1 the PostgreSQL job upgrades every published release with the server it built", () => {
    for (const scriptName of [
      "release-upgrades",
      "upgrade-databases",
      "published-releases",
      "missing-fields",
      "release-files",
      "github-api",
    ]) {
      const file = `scripts/release/${scriptName}.ts`;
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    expect(areasFor(["scripts/release/release-upgrades.test.ts"]).rust).toBe(false);
    const runs = (ciWorkflow.jobs["server-postgres"]?.steps ?? []).map((step) => step.run ?? "");
    const buildPosition = runs.findIndex((run) => run.startsWith("cargo nextest run"));
    const upgradePosition = runs.indexOf(
      "bun scripts/release/release-upgrades.ts --new-binary target/debug/dbtablesketch",
    );
    expect(buildPosition).toBeGreaterThanOrEqual(0);
    expect(upgradePosition).toBeGreaterThan(buildPosition);
    // Without the address of the job's PostgreSQL the script ends with its usage.
    const upgradeStep = ciWorkflow.jobs["server-postgres"]?.steps?.[upgradePosition];
    expect(upgradeStep?.env?.DBTABLESKETCH_UPGRADE_DATABASE_URL).toContain("@localhost:5432/");
  });

  test("CR-03.11 the file format's schema and fixtures run Rust and JavaScript checks", () => {
    for (const file of [
      "packages/file-format/schema/dbtablesketch.schema.json",
      "packages/file-format/fixtures/valid/blog.dbts.json",
      "packages/file-format/fixtures/releases/0.1.0-beta.1.dbts.json",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    expect(areasFor(["packages/file-format/src/read.ts"]).rust).toBe(false);
  });

  test("CR-03.3 changes to the protocol package run the Rust job, which runs its conformance suite", () => {
    for (const file of [
      "packages/core-protocol/src/requests.ts",
      "packages/core-protocol/conformance/checks/session-checks.ts",
    ]) {
      expect(areasFor([file]).rust, file).toBe(true);
      expect(areasFor([file]).js, file).toBe(true);
    }
    const runs = (ciWorkflow.jobs.rust?.steps ?? []).map((step) => step.run ?? "");
    expect(runs.some((run) => run.includes("bun test crates/dbtablesketch-core-harness/"))).toBe(
      true,
    );
  });

  test("DR-02.1 the canvas speed check runs on every change to the canvas and what it draws through", () => {
    for (const file of [
      "apps/web/src/lib/features/canvas/canvas-view.svelte",
      "apps/web/src/lib/state/render-cache.svelte.ts",
      "apps/web/src/lib/core/ts-core/render-data.ts",
      "packages/core-protocol/src/render.ts",
      "packages/ui/src/theme.css",
      "performance-budgets.json",
      "apps/web/tests/performance/canvas-speed.spec.ts",
      "apps/web/src/lib/features/canvas-ui/auto-layout.ts",
      "apps/web/tests/performance/auto-layout-speed.spec.ts",
      "apps/web/src/lib/features/shell/diagram-editor.svelte",
      "apps/web/src/lib/features/shell/virtual-window.ts",
      "apps/web/src/lib/features/issues/issues-panel.svelte",
      "apps/web/src/lib/features/discussions/message-text/message-text.svelte",
    ]) {
      expect(areasFor([file]).canvas, file).toBe(true);
    }
    for (const file of [
      "apps/web/src/lib/features/inspector/inspector-panel.svelte",
      "docs/wiki/editor/tables.md",
      "scripts/ci/gate.ts",
    ]) {
      expect(areasFor([file]).canvas, file).toBe(false);
    }
  });

  test("WS-01.2 changes to the site's sources run the website workflow", () => {
    for (const file of [
      "website/src/routes/+page.svelte",
      "apps/web/src/app.html",
      "packages/ui/src/theme.css",
      "docs/wiki/getting-started.md",
      "CHANGELOG.md",
      "scripts/build-pages-site.ts",
      "scripts/build-tagged-app.ts",
      "scripts/site-versions.ts",
      "scripts/user-docs-file.ts",
      "scripts/version.ts",
      "scripts/acceptance.ts",
    ]) {
      expect(areasFor([file]).website, file).toBe(true);
    }
    expect(areasFor(["docs/plans/07-site.md"]).website).toBe(false);
    expect(areasFor(["crates/dbtablesketch-core-harness/src/main.rs"]).website).toBe(false);
  });

  test("WS-04.1 the job that builds the site has the history, since its versions are the tags", () => {
    const websiteWorkflow = workflows.find(([file]) => file === "website.yml")?.[1] as Workflow & {
      jobs: Record<string, { steps?: { uses?: string; with?: Record<string, unknown> }[] }>;
    };
    const checkoutStep = websiteWorkflow.jobs.build?.steps?.find((step) =>
      step.uses?.startsWith("actions/checkout@"),
    );
    expect(checkoutStep?.with?.["fetch-depth"]).toBe(0);
  });

  test("WS-04.2 the stable release's app is kept or built only where a stable tag names one", () => {
    const websiteWorkflow = workflows.find(([file]) => file === "website.yml")?.[1] as Workflow & {
      jobs: Record<string, { steps?: { if?: string; uses?: string; run?: string }[] }>;
    };
    const steps = websiteWorkflow.jobs.build?.steps ?? [];
    const taggedAppSteps = steps.filter(
      (step) =>
        step.uses?.startsWith("actions/cache@") || step.run === "bun scripts/build-tagged-app.ts",
    );
    expect(taggedAppSteps).toHaveLength(2);
    for (const step of taggedAppSteps) {
      expect(step.if).toBe(
        "needs.changes.outputs.website == 'true' && steps.tagged_app.outputs.key != ''",
      );
    }
  });

  test("WS-08.1 what the site reads of a release and the server's descriptions run its workflow", () => {
    for (const file of [
      "scripts/release/release-assets.ts",
      "scripts/release/reference-files.ts",
      "scripts/ci/openapi-description.ts",
      "crates/dbtablesketch-server/openapi/v1.json",
      "crates/dbtablesketch-server/mcp/tools.json",
    ]) {
      expect(areasFor([file]).website, file).toBe(true);
    }
    expect(areasFor(["crates/dbtablesketch-server/src/main.rs"]).website).toBe(false);
  });

  test("DR-02.4 Rust runs on Linux, and on macOS and Windows on main, and clippy warnings fail", () => {
    expect(ciWorkflow.jobs.rust?.strategy?.matrix?.os).toEqual(["ubuntu-latest"]);
    const desktopJob = ciWorkflow.jobs["rust-desktop"];
    expect(desktopJob?.strategy?.matrix?.os).toEqual(["macos-latest", "windows-latest"]);
    expect(desktopJob?.name).toBe("rust (${{ matrix.os }})");
    expect(macosCheckName).toBe("rust (macos-latest)");
    const runsOf = (jobName: string) =>
      (ciWorkflow.jobs[jobName]?.steps ?? []).map((step) => step.run ?? "");
    for (const jobName of ["rust", "rust-desktop"]) {
      const clippyRuns = runsOf(jobName).filter((run) => run.includes("cargo clippy"));
      expect(clippyRuns.some((run) => run.includes("-D warnings"))).toBe(true);
    }
    // The tests have a disk of their own: with the lints and the release builds they filled one.
    expect(runsOf("rust-tests").some((run) => run.includes("cargo nextest run"))).toBe(true);
    expect(runsOf("rust").some((run) => run.includes("cargo nextest run"))).toBe(false);
    expect(runsOf("rust-desktop")).toContain("cargo test --locked --no-fail-fast");
  });

  // Ubuntu 26.04 (ubuntu-latest) lacks fonts Playwright's --with-deps installs (#548).
  test("every job that installs Chromium with its system packages runs on Ubuntu 24.04", () => {
    const chromiumJobs = workflows.flatMap(([file, workflow]) =>
      Object.entries(
        workflow.jobs as Record<string, { "runs-on"?: string; steps?: { run?: string }[] }>,
      )
        .filter(([, job]) =>
          (job.steps ?? []).some((step) => step.run?.includes("playwright install --with-deps")),
        )
        .map(([jobName, job]) => ({ job: `${file} ${jobName}`, runner: job["runs-on"] })),
    );
    expect(chromiumJobs.length).toBe(8);
    for (const chromiumJob of chromiumJobs) {
      expect(chromiumJob.runner, chromiumJob.job).toMatch(/^ubuntu-24\.04(-arm)?$/);
    }
  });
});

describe("gate", () => {
  test("DR-02.2 the passed gate fails when any other job fails", () => {
    expect(failedJobs({ a: { result: "success" }, b: { result: "skipped" } })).toEqual([]);
    expect(failedJobs({ a: { result: "success" }, b: { result: "failure" } })).toEqual([
      "b: failure",
    ]);
    expect(failedJobs({ a: { result: "cancelled" } })).toEqual(["a: cancelled"]);
  });
});
