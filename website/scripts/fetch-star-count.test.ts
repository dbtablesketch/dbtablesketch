import { describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { starCountFile } from "../lib/community/star-count";
import { readStarCount, runFetchStarCount } from "./fetch-star-count";

/** Runs the step against a local stand-in for GitHub's API; returns what it wrote and was asked. */
async function runAgainst(
  answer: () => Response,
  fixedCount = "",
): Promise<{ written: unknown; authorizations: (string | null)[] }> {
  const authorizations: (string | null)[] = [];
  const server = Bun.serve({
    port: 0,
    fetch: (request) => {
      authorizations.push(request.headers.get("authorization"));
      return answer();
    },
  });
  const folder = mkdtempSync(join(tmpdir(), "fetch-star-count-"));
  const warnSpy = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const filePath = join(folder, "star-count.generated.json");
    await runFetchStarCount({
      filePath,
      fixedCount,
      token: "a-token",
      apiUrl: `http://localhost:${server.port}`,
    });
    return { written: JSON.parse(readFileSync(filePath, "utf8")), authorizations };
  } finally {
    warnSpy.mockRestore();
    rmSync(folder, { recursive: true, force: true });
    await server.stop(true);
  }
}

describe("fetch-star-count", () => {
  test("GitHub's count is written, asked for with the token", async () => {
    const { written, authorizations } = await runAgainst(() =>
      Response.json({ stargazers_count: 42 }),
    );
    expect(written).toBe(42);
    expect(authorizations).toEqual(["Bearer a-token"]);
  });

  test("a refused request writes null and does not fail the build", async () => {
    const { written } = await runAgainst(() => new Response("rate limit", { status: 403 }));
    expect(written).toBeNull();
  });

  test("a fixed count is used without asking GitHub", async () => {
    const { written, authorizations } = await runAgainst(() => new Response(null), "1234");
    expect(written).toBe(1234);
    expect(authorizations).toEqual([]);
  });

  test("only whole numbers count as stars", () => {
    expect(readStarCount("7")).toBe(7);
    for (const value of ["", "many", "1.5", -1, undefined, null]) {
      expect(readStarCount(value)).toBeNull();
    }
  });

  test("the generated file is not committed", () => {
    const ignoreCheck = spawnSync("git", ["check-ignore", "--quiet", starCountFile], {
      cwd: join(import.meta.dir, ".."),
    });
    // Exit code 0: git ignores the path.
    expect(ignoreCheck.status).toBe(0);
  });
});
