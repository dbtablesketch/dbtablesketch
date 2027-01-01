// Which run of a workflow counts for a stable release (DR-08.10), against a server that answers as
// GitHub does, and the refusal as Publish stable gives it.
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { join } from "node:path";

import type { CommitRun } from "./release-decisions";

const commitSha = "a".repeat(40);
const passedRun: CommitRun = { id: 1, event: "push", status: "completed", conclusion: "success" };

/** The runs the server has for each workflow file, newest or not. */
let runsByFile: Record<string, CommitRun[]> = {};
let askedAddresses: URL[] = [];

const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch(request) {
    const address = new URL(request.url);
    askedAddresses.push(address);
    const fileName = /\/actions\/workflows\/([^/]+)\/runs$/.exec(address.pathname)?.[1] ?? "";
    return Response.json({ workflow_runs: runsByFile[fileName] ?? [] });
  },
});

afterAll(() => server.stop(true));

beforeEach(() => {
  askedAddresses = [];
  runsByFile = {
    "ci.yml": [passedRun],
    "platforms.yml": [passedRun],
    "platforms-server.yml": [passedRun],
  };
});

async function runTestedPlatforms(): Promise<{ exitCode: number; output: string }> {
  const command = Bun.spawn(["bun", join(import.meta.dir, "release.ts"), "tested-platforms"], {
    env: {
      PATH: process.env.PATH ?? "",
      GITHUB_API_URL: server.url.origin,
      GITHUB_REPOSITORY: "example/diagrams",
      GITHUB_TOKEN: "no-token",
      COMMIT_SHA: commitSha,
      COMMIT_BRANCH: "main",
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [output, errors, exitCode] = await Promise.all([
    new Response(command.stdout).text(),
    new Response(command.stderr).text(),
    command.exited,
  ]);
  return { exitCode, output: `${output}${errors}` };
}

describe("release.ts tested-platforms", () => {
  test("DR-08.10 it goes on when every workflow has passed on the commit, which it asks for by name", async () => {
    const { exitCode, output } = await runTestedPlatforms();
    expect(output).toContain("CI, Platforms, Platforms server have passed");
    expect(exitCode).toBe(0);
    expect(askedAddresses).toHaveLength(3);
    for (const address of askedAddresses) {
      expect(address.searchParams.get("head_sha")).toBe(commitSha);
      expect(address.searchParams.get("branch")).toBe("main");
    }
  });

  test("DR-08.10 it refuses without the runs", async () => {
    runsByFile = { "ci.yml": [passedRun] };
    const { exitCode, output } = await runTestedPlatforms();
    expect(exitCode).toBe(1);
    expect(output).toContain("The stable release is refused");
    expect(output).toContain("- Platforms: it has not run on this commit");
    expect(output).toContain("- Platforms server: it has not run on this commit");
  });

  test("DR-08.10 the newest run counts, and one of a pull request never does", async () => {
    const failedRun: CommitRun = { ...passedRun, conclusion: "failure" };
    runsByFile["platforms.yml"] = [failedRun, { ...passedRun, id: 2, event: "workflow_dispatch" }];
    expect((await runTestedPlatforms()).exitCode).toBe(0);

    runsByFile["platforms.yml"] = [{ ...failedRun, id: 2 }, passedRun];
    expect((await runTestedPlatforms()).output).toContain("gh run rerun 2 --failed");

    runsByFile["platforms.yml"] = [{ ...passedRun, event: "pull_request" }];
    expect((await runTestedPlatforms()).exitCode).toBe(1);
  });
});
