// How the roadmap sync talks to GitHub: one `gh` runner, which tests replace with a fake
// (fake-gh.ts), and small helpers for GraphQL and REST calls with a JSON body.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Runs `gh` with the given arguments and returns its standard output. */
export type GhRunner = (args: string[]) => string;

/** What to do after a failed call: wait and try again, or stop the whole sync. */
export function shouldRetry(errorText: string): boolean {
  if (/rate limit|abuse/i.test(errorText)) {
    return false;
  }
  return /HTTP 5\d\d|timeout|timed out|connection|EOF/i.test(errorText);
}

/**
 * The real runner: `gh`, tried again when GitHub or the network fails for a moment. A rate
 * limit stops the sync in place of calling again: what is done is kept, so a later run goes
 * on from there.
 */
export function realGh(args: string[]): string {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const result = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
    if (result.status === 0) {
      return result.stdout.trim();
    }
    const errorText = `${result.stderr} ${result.stdout}`.trim().slice(0, 2000);
    console.error(`attempt ${attempt} failed: ${errorText}`);
    if (!shouldRetry(errorText)) {
      break;
    }
    Bun.sleepSync(attempt * 15_000);
  }
  throw new Error(`gave up: gh ${args.slice(0, 4).join(" ")}`);
}

function writeInput(value: unknown): string {
  const inputPath = join(tmpdir(), `roadmap-input-${process.pid}.json`);
  writeFileSync(inputPath, JSON.stringify(value));
  return inputPath;
}

export function callGraphql<T>(
  gh: GhRunner,
  query: string,
  variables: Record<string, unknown> = {},
): T {
  const output = gh(["api", "graphql", "--input", writeInput({ query, variables })]);
  const parsed = JSON.parse(output) as { data: T; errors?: unknown };
  if (parsed.errors) {
    throw new Error(`GraphQL errors: ${JSON.stringify(parsed.errors)}`);
  }
  return parsed.data;
}

export function postJson(gh: GhRunner, path: string, body: unknown): void {
  gh(["api", "--method", "POST", path, "--input", writeInput(body)]);
}
