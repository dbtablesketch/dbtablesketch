// Reads the repository's GitHub stars for the site's header before `next build`, and writes them to
// lib/community/star-count.generated.json. The count is only decoration, so a request that fails
// never fails the build: it writes null, and the header shows no number.
//
//     bun scripts/fetch-star-count.ts
//
// Reads GitHub's API (with GITHUB_TOKEN as a bearer token when set), or takes the number in
// SITE_STAR_COUNT, for the fixture builds and to look at the header with any count.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { starCountFile } from "../lib/community/star-count";

const repository = "dbtablesketch/dbtablesketch";
const requestTimeoutMs = 10_000;

/** A count as text or from the API's answer; null for anything that is no whole number. */
export function readStarCount(value: unknown): number | null {
  const count = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof count === "number" && Number.isInteger(count) && count >= 0 ? count : null;
}

/** The repository's stars from GitHub's API; throws when it does not answer with them. */
async function fetchStarCount({
  token,
  apiUrl,
}: {
  token: string;
  apiUrl: string;
}): Promise<number> {
  const response = await fetch(`${apiUrl}/repos/${repository}`, {
    headers: {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(token === "" ? {} : { authorization: `Bearer ${token}` }),
    },
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
  if (!response.ok) {
    throw new Error(`GitHub answered ${response.status} for the repository`);
  }
  const answer = (await response.json()) as { stargazers_count?: unknown };
  const starCount = readStarCount(answer.stargazers_count);
  if (starCount === null) {
    throw new Error("GitHub's answer has no star count");
  }
  return starCount;
}

/** Runs the step: writes the count, or null with a warning, and returns what it wrote. */
export async function runFetchStarCount({
  filePath,
  fixedCount,
  token,
  apiUrl,
}: {
  filePath: string;
  /** SITE_STAR_COUNT; empty to ask GitHub. */
  fixedCount: string;
  token: string;
  apiUrl: string;
}): Promise<number | null> {
  let starCount: number | null = null;
  if (fixedCount !== "") {
    starCount = readStarCount(fixedCount);
  } else {
    try {
      starCount = await fetchStarCount({ token, apiUrl });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`Could not read the stars (${message}); the header shows no count.`);
    }
  }
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(starCount)}\n`);
  if (starCount !== null) {
    console.log(`GitHub stars: ${starCount}.`);
  }
  return starCount;
}

if (import.meta.main) {
  await runFetchStarCount({
    filePath: join(import.meta.dir, "..", starCountFile),
    fixedCount: process.env.SITE_STAR_COUNT ?? "",
    token: process.env.GITHUB_TOKEN ?? "",
    apiUrl: process.env.GITHUB_API_URL ?? "https://api.github.com",
  });
}
