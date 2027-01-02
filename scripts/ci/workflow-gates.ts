// Rules every workflow follows so required checks always report (docs/plans/08-releases.md):
// no path filters in the trigger, no job-level `if` except on the gate, and a `passed` gate
// that always runs and waits for every other job. Only a push to this repository publishes, so a
// workflow that another run starts asks where that run came from before it checks its commit out.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Step = {
  id?: string;
  if?: unknown;
  uses?: string;
  run?: string;
  env?: Record<string, unknown>;
  with?: Record<string, unknown>;
};
type Job = { if?: unknown; needs?: string | string[]; [key: string]: unknown };
export type Workflow = { on?: unknown; jobs?: Record<string, Job> };

const filteredEvents = ["pull_request", "pull_request_target", "push"];

function stepsOf(job: Job): Step[] {
  return (job.steps ?? []) as Step[];
}

/** The first step of a job that works on the commit of the run that started the workflow (DR-04.5). */
export const sourceCheckScript = `if [ "$EVENT_NAME" = "workflow_dispatch" ]; then
  is_ours=true
  revision="$OWN_REVISION"
elif [ "$EVENT_NAME" = "workflow_run" ] && [ "$RUN_REPOSITORY" = "$GITHUB_REPOSITORY" ] && [[ " $PUBLISHING_EVENTS " == *" $RUN_EVENT "* ]]; then
  is_ours=true
  revision="$RUN_REVISION"
else
  is_ours=false
  revision=""
  echo "Not a push to this repository, so there is nothing to do."
fi
echo "is_ours=$is_ours" >> "$GITHUB_OUTPUT"
echo "revision=$revision" >> "$GITHUB_OUTPUT"
`;

const sourceCheckVariables: Record<string, string> = {
  EVENT_NAME: "${{ github.event_name }}",
  OWN_REVISION: "${{ github.sha }}",
  RUN_EVENT: "${{ github.event.workflow_run.event }}",
  RUN_REPOSITORY: "${{ github.event.workflow_run.head_repository.full_name }}",
  RUN_REVISION: "${{ github.event.workflow_run.head_sha }}",
};

// A start by hand needs write access to this repository, as a push does.
const allowedPublishingEvents = ["push", "workflow_dispatch"];

function isSourceCheck(step: Step | undefined): boolean {
  const { PUBLISHING_EVENTS: publishingEvents, ...variables } = step?.env ?? {};
  return (
    step?.id === "source" &&
    step.if === undefined &&
    step.run === sourceCheckScript &&
    Bun.deepEquals(variables, sourceCheckVariables) &&
    typeof publishingEvents === "string" &&
    publishingEvents.split(" ").every((event) => allowedPublishingEvents.includes(event))
  );
}

/**
 * What a workflow that another run starts does with that run's commit before it has asked where the
 * run came from. A checkout without a `ref` takes the default branch's commit and needs no question.
 */
function startedRunProblems(name: string, jobs: Record<string, Job>): string[] {
  const problems: string[] = [];
  for (const [jobName, job] of Object.entries(jobs)) {
    const steps = stepsOf(job);
    const jobSettings = { ...job, steps: undefined };
    const hasSourceCheck = isSourceCheck(steps[0]);
    const otherSteps = hasSourceCheck ? steps.slice(1) : steps;
    for (const step of otherSteps) {
      const isCheckout = /^actions\/checkout@/i.test(step.uses ?? "");
      if (!isCheckout || (step.with?.ref === undefined && step.with?.repository === undefined)) {
        continue;
      }
      if (
        !hasSourceCheck ||
        step.if !== "steps.source.outputs.is_ours == 'true'" ||
        step.with?.ref !== "${{ steps.source.outputs.revision }}" ||
        step.with?.repository !== undefined
      ) {
        problems.push(
          `${name}: job "${jobName}" checks out a commit before the source step has said that it is ours`,
        );
      }
    }
    // The commit comes from the source step alone, for called workflows and scripts too.
    if (
      /workflow_run\.(head_(?!branch)|pull_requests)/i.test(
        JSON.stringify([jobSettings, otherSteps]),
      )
    ) {
      problems.push(
        `${name}: job "${jobName}" reads the commit from the event; use the source step's revision`,
      );
    }
  }
  return problems;
}

/** Every rule the workflow breaks, as readable messages. */
export function workflowProblems(name: string, workflow: Workflow): string[] {
  const problems: string[] = [];
  const triggers = typeof workflow.on === "object" && workflow.on !== null ? workflow.on : {};
  for (const event of filteredEvents) {
    const config = (triggers as Record<string, unknown>)[event];
    if (config && typeof config === "object" && ("paths" in config || "paths-ignore" in config)) {
      problems.push(`${name}: the ${event} trigger filters by path; use a changes job instead`);
    }
  }
  const jobs = workflow.jobs ?? {};
  if (JSON.stringify(workflow.on ?? null).includes('"workflow_run"')) {
    problems.push(...startedRunProblems(name, jobs));
  }
  for (const [jobName, job] of Object.entries(jobs)) {
    for (const step of stepsOf(job)) {
      if (/\$\{\{(?!\s*matrix\.)/.test(step.run ?? "")) {
        problems.push(`${name}: job "${jobName}" puts a value into a shell line; use env instead`);
      }
    }
  }
  const gate = jobs.passed;
  if (!gate) {
    problems.push(`${name}: no "passed" gate job`);
    return problems;
  }
  if (typeof gate.if !== "string" || !gate.if.includes("always()")) {
    problems.push(`${name}: the passed gate must run with if: always()`);
  }
  const waitsFor = new Set(Array.isArray(gate.needs) ? gate.needs : gate.needs ? [gate.needs] : []);
  for (const [jobName, job] of Object.entries(jobs)) {
    if (jobName === "passed") {
      continue;
    }
    if (!waitsFor.has(jobName)) {
      problems.push(`${name}: the passed gate does not wait for job "${jobName}"`);
    }
    if (job.if !== undefined) {
      problems.push(
        `${name}: job "${jobName}" has a job-level if, so it can be skipped; use step conditions`,
      );
    }
  }
  return problems;
}

/** Every workflow in a folder, parsed. */
export function readWorkflows(folder: string): [string, Workflow][] {
  return readdirSync(folder)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => [file, Bun.YAML.parse(readFileSync(join(folder, file), "utf8")) as Workflow]);
}
