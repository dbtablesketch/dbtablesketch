// The workflow that uses the server's files on each system (DR-08.9).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { releaseTargets } from "../release/release-assets";

type Step = { run?: string; env?: Record<string, string> };
type MatrixEntry = { target: string; runner: string; system?: string; shard?: string };
type Job = {
  "runs-on"?: string;
  strategy?: { matrix?: { include?: MatrixEntry[] } };
  steps?: Step[];
};

const readWorkflow = (fileName: string) =>
  Bun.YAML.parse(
    readFileSync(join(import.meta.dir, "..", "..", ".github", "workflows", fileName), "utf8"),
  ) as { on: Record<string, unknown>; jobs: Record<string, Job> };

const serverWorkflow = readWorkflow("platforms-server.yml");
const commandsOf = (job: Job | undefined) => (job?.steps ?? []).map((step) => step.run ?? "");

describe("platforms-server.yml", () => {
  test("DR-08.9 it is started by hand and never by a pull request", () => {
    expect(serverWorkflow.on).toHaveProperty("workflow_dispatch");
    expect(serverWorkflow.on).not.toHaveProperty("pull_request");
  });

  test("DR-08.9 every file of a release is built once as there, and the docs are followed with it", () => {
    const targets = releaseTargets.map(({ target, runner }) => ({ target, runner }));
    expect(serverWorkflow.jobs.file?.strategy?.matrix?.include).toEqual(targets);
    expect(serverWorkflow.jobs.docs?.strategy?.matrix?.include).toEqual(targets);
    const releaseBuild = commandsOf(readWorkflow("release.yml").jobs.build).find((command) =>
      command.startsWith("cargo build"),
    );
    expect(releaseBuild).toBeDefined();
    expect(commandsOf(serverWorkflow.jobs.file)).toContain(releaseBuild ?? "");
    for (const jobName of ["docs", "specs", "image"]) {
      expect(commandsOf(serverWorkflow.jobs[jobName]).join("\n"), jobName).not.toContain("cargo");
    }
  });

  test("DR-08.9 all of the server's tests run against the file for each system", () => {
    const { specs } = serverWorkflow.jobs;
    const entries = specs?.strategy?.matrix?.include ?? [];
    for (const system of ["linux", "windows", "macos"]) {
      const ofSystem = entries.filter((entry) => entry.system === system);
      expect(ofSystem.length, system).toBeGreaterThan(0);
      expect(ofSystem.map(({ shard }) => shard)).toEqual(
        ofSystem.map((_, index) => `${index + 1}/${ofSystem.length}`),
      );
      for (const { target, runner } of ofSystem) {
        expect(releaseTargets.find((candidate) => candidate.target === target)).toMatchObject({
          os: system,
          runner,
        });
      }
    }
    const testStep = specs?.steps?.find((step) => step.run?.includes("playwright test"));
    expect(testStep?.run).toContain("-c playwright.server.config.ts");
    expect(testStep?.env?.E2E_SERVER_IS_PUBLISHED).toBe("true");
  });

  test("DR-08.9 the image for ARM gets the checks of docker.yml's image", () => {
    const { image } = serverWorkflow.jobs;
    expect(image?.["runs-on"]).toBe("ubuntu-24.04-arm");
    for (const command of [
      "docker-image-checks.ts dbtablesketch:check --version",
      "docker-image-checks.ts dbtablesketch:check --run",
      "bun run test:docker-smoke",
      "backup-page.ts dbtablesketch:check",
    ]) {
      expect(commandsOf(readWorkflow("docker.yml").jobs.image).join("\n")).toContain(command);
      expect(commandsOf(image).join("\n")).toContain(command);
    }
  });
});
