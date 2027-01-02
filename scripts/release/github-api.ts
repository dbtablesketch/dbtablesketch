// The few GitHub REST calls the release workflows make, with the workflow's token
// (GITHUB_TOKEN) on its repository (GITHUB_REPOSITORY). The decisions in
// `release-decisions.ts` never import this file, so they are tested without the network.

import type { CommitRun, WorkflowJob } from "./release-decisions";

type PullRequest = { number: number; head: { ref: string } };
type CodeScanningAlert = {
  number: number;
  rule?: { id?: string; severity?: string | null; security_severity_level?: string | null };
  most_recent_instance?: { location?: { path?: string } };
};

function requiredEnvironment(name: string): string {
  const value = process.env[name] ?? "";
  if (value === "") {
    throw new Error(`${name} is not set`);
  }
  return value;
}

/** GET a path under the repository (`/pulls?state=open`), as parsed JSON. */
export async function fetchGitHubJson<Body>(repositoryPath: string): Promise<Body> {
  const apiUrl = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const repository = requiredEnvironment("GITHUB_REPOSITORY");
  const response = await fetch(`${apiUrl}/repos/${repository}${repositoryPath}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${requiredEnvironment("GITHUB_TOKEN")}`,
      "x-github-api-version": "2022-11-28",
    },
  });
  if (!response.ok) {
    const answer = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(
      `GitHub answered ${response.status} for ${repositoryPath}: ${answer?.message ?? response.statusText}`,
    );
  }
  return (await response.json()) as Body;
}

/** The latest CI run on a commit pushed to a branch, null when CI never ran on it. */
async function fetchLatestCiRun(commitSha: string): Promise<CommitRun | null> {
  const answer = await fetchGitHubJson<{ workflow_runs?: CommitRun[] }>(
    `/actions/workflows/ci.yml/runs?head_sha=${encodeURIComponent(commitSha)}&event=push&per_page=1`,
  );
  return answer.workflow_runs?.[0] ?? null;
}

/**
 * How the latest CI run on a pushed commit ended: its conclusion once finished, its status
 * (`queued`, `in_progress`) while it runs, null when CI never ran on it.
 */
export async function fetchCiConclusion(commitSha: string): Promise<string | null> {
  const latestRun = await fetchLatestCiRun(commitSha);
  return latestRun === null ? null : (latestRun.conclusion ?? latestRun.status);
}

/**
 * The newest run of a workflow on a commit of a branch, null when it never ran there. Only a push
 * or a start by hand counts: a pull request from a fork can have a branch of the same name.
 */
export async function fetchRunOnBranch(
  workflowFileName: string,
  commitSha: string,
  branchName: string,
): Promise<CommitRun | null> {
  const answer = await fetchGitHubJson<{ workflow_runs?: CommitRun[] }>(
    `/actions/workflows/${workflowFileName}/runs?head_sha=${encodeURIComponent(commitSha)}&branch=${encodeURIComponent(branchName)}&per_page=100`,
  );
  const [newestRun] = (answer.workflow_runs ?? [])
    .filter((run) => run.event === "push" || run.event === "workflow_dispatch")
    .sort((left, right) => right.id - left.id);
  return newestRun ?? null;
}

const jobsPerPage = 100;

/** Every job of a workflow run, of all its attempts, page by page. */
export async function fetchWorkflowJobs(runId: string): Promise<WorkflowJob[]> {
  const jobs: WorkflowJob[] = [];
  for (let page = 1; ; page += 1) {
    const answer = await fetchGitHubJson<{ jobs?: WorkflowJob[] }>(
      `/actions/runs/${encodeURIComponent(runId)}/jobs?filter=all&per_page=${jobsPerPage}&page=${page}`,
    );
    const jobsOfPage = answer.jobs ?? [];
    jobs.push(...jobsOfPage);
    if (jobsOfPage.length < jobsPerPage) {
      return jobs;
    }
  }
}

/** Open release pull requests (`release/*` into develop) and open develop into main ones. */
export async function fetchOpenReleasePullRequestNumbers(): Promise<number[]> {
  const intoDevelop = await fetchGitHubJson<PullRequest[]>(
    "/pulls?state=open&base=develop&per_page=100",
  );
  const intoMain = await fetchGitHubJson<PullRequest[]>("/pulls?state=open&base=main&per_page=100");
  return [
    ...intoDevelop.filter((pullRequest) => pullRequest.head.ref.startsWith("release/")),
    ...intoMain.filter((pullRequest) => pullRequest.head.ref === "develop"),
  ].map((pullRequest) => pullRequest.number);
}

function describeAlert(alert: CodeScanningAlert): string {
  const rule = alert.rule?.id ?? "unknown rule";
  const severity = alert.rule?.security_severity_level ?? alert.rule?.severity ?? "unknown";
  const path = alert.most_recent_instance?.location?.path ?? "unknown file";
  return `#${alert.number} ${rule} (${severity}) in ${path}`;
}

/**
 * The open code scanning alerts on a branch. Fails closed: when they cannot be read, `problem`
 * says why and the release is refused, never treated as "no alerts" (DR-04.4).
 */
export async function fetchCodeScanningAlerts(
  branchName: string,
): Promise<{ alerts: string[]; problem: string | null }> {
  try {
    const alerts = await fetchGitHubJson<CodeScanningAlert[]>(
      `/code-scanning/alerts?state=open&ref=${encodeURIComponent(`refs/heads/${branchName}`)}&per_page=100`,
    );
    return { alerts: alerts.map(describeAlert), problem: null };
  } catch (error) {
    return { alerts: [], problem: (error as Error).message };
  }
}
