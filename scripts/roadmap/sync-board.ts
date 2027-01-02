// Puts the project board (board.ts) on GitHub: the board itself, its fields, workflows, texts,
// views, status update, items and the items' values. It reads the board once per run and sends
// only what differs, so a second run changes nothing (DR-07.3).
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import {
  boardTasks,
  boardViews,
  type BoardView,
  partLabel,
  projectDescription,
  projectOwner,
  projectReadme,
  projectTitle,
  reportedField,
  reportLabels,
  singleSelectFields,
  statusUpdate,
  unwantedWorkflows,
  type WantedOption,
} from "./board";
import { areas, closedItemStatus, milestones, newItemStatus, repository } from "./config";
import { callGraphql, type GhRunner, postJson } from "./github";
import type { RoadmapIssue } from "./plan";

export type BoardSyncOptions = {
  gh: GhRunner;
  projectPath: string;
  dryRun: boolean;
  pause: () => void;
  log: (line: string) => void;
};

/** An issue of the repository, as `gh issue list` gives it. */
export type RepositoryIssue = {
  id: string;
  number: number;
  state: string;
  createdAt: string;
  labels: { name: string }[];
  milestone: { title: string } | null;
};

export type BoardSyncSummary = {
  boardItemsAdded: number;
  boardItemsRemoved: number;
  /** Items whose Area, Target, Status or Reported were set (or would be, in a dry run). */
  boardItemsChanged: number;
};

type ProjectInfo = { number: number; id: string; url: string };
type FieldOption = WantedOption & { id: string };
type FieldNode = { id: string; databaseId: number; name: string; options?: FieldOption[] };
type Named = { nodes: { name: string }[] };
type ViewNode = {
  id: string;
  name: string;
  layout: string;
  filter: string | null;
  configuration: { visibleFields: Named };
  groupByFields: Named;
  verticalGroupByFields: Named;
  sortByFields: { nodes: { direction: string; field: { name: string } }[] };
};
type BoardSettings = {
  id: string;
  title: string;
  shortDescription: string | null;
  readme: string | null;
  public: boolean;
  fields: { nodes: FieldNode[] };
  views: { nodes: ViewNode[] };
  workflows: { nodes: { id: string; name: string }[] };
  repositories: { nodes: { nameWithOwner: string }[] };
  statusUpdates: { nodes: { status: string; body: string | null }[] };
};
type BoardItem = { id: string; labels?: string[]; values: Record<string, string> };
/** What an item should show; an undefined value is left as it is. */
type WantedItem = { number: number; values: Record<string, string | undefined> };

const addBatchSize = 20;
const valueBatchSize = 10;

const fieldName = "... on ProjectV2FieldCommon { name }";
const settingsQuery = `query BoardSettings($owner: String!, $number: Int!) {
  organization(login: $owner) { projectV2(number: $number) {
    id title shortDescription readme public
    fields(first: 50) { nodes {
      ... on ProjectV2FieldCommon { id databaseId name }
      ... on ProjectV2SingleSelectField { options { id name color description } }
    } }
    views(first: 50) { nodes {
      id name layout filter
      configuration { visibleFields(first: 50) { nodes { ${fieldName} } } }
      groupByFields(first: 5) { nodes { ${fieldName} } }
      verticalGroupByFields(first: 5) { nodes { ${fieldName} } }
      sortByFields(first: 5) { nodes { direction field { ${fieldName} } } }
    } }
    workflows(first: 50) { nodes { id name } }
    repositories(first: 20) { nodes { nameWithOwner } }
    statusUpdates(first: 50) { nodes { status body } }
  } }
}`;

const createFieldMutation = `mutation CreateField($projectId: ID!, $name: String!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
  createProjectV2Field(input: { projectId: $projectId, dataType: SINGLE_SELECT, name: $name, singleSelectOptions: $options }) { clientMutationId }
}`;
const createDateFieldMutation = `mutation CreateDateField($projectId: ID!, $name: String!) {
  createProjectV2Field(input: { projectId: $projectId, dataType: DATE, name: $name }) { clientMutationId }
}`;
const updateFieldMutation = `mutation UpdateField($fieldId: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]) {
  updateProjectV2Field(input: { fieldId: $fieldId, singleSelectOptions: $options }) { clientMutationId }
}`;
const updateProjectMutation = `mutation UpdateProject($projectId: ID!, $title: String!, $description: String!, $readme: String!) {
  updateProjectV2(input: { projectId: $projectId, title: $title, shortDescription: $description, readme: $readme, public: true }) { clientMutationId }
}`;
const deleteWorkflowMutation = `mutation DeleteWorkflow($workflowId: ID!) {
  deleteProjectV2Workflow(input: { workflowId: $workflowId }) { clientMutationId }
}`;
const deleteViewMutation = `mutation DeleteView($viewId: ID!) {
  deleteProjectV2View(input: { viewId: $viewId }) { clientMutationId }
}`;
const statusUpdateMutation = `mutation PostStatusUpdate($projectId: ID!, $status: ProjectV2StatusUpdateStatus!, $body: String!) {
  createProjectV2StatusUpdate(input: { projectId: $projectId, status: $status, body: $body }) { clientMutationId }
}`;

function inBatches<T>(list: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let start = 0; start < list.length; start += size) {
    batches.push(list.slice(start, start + size));
  }
  return batches;
}

/** One text for everything a view shows, to compare the wanted view with the one on GitHub. */
function describeWantedView(view: BoardView): string {
  return JSON.stringify([
    view.name,
    view.layout,
    view.filter,
    view.visibleFields.toSorted(),
    view.groupBy ?? "",
    view.columnsBy ?? "",
    view.sortBy ? `${view.sortBy.field} ${view.sortBy.direction}` : "",
  ]);
}

function describeViewNode(view: ViewNode): string {
  const layout = view.layout.replace("_LAYOUT", "").toLowerCase();
  const firstName = (names: Named) => names.nodes[0]?.name ?? "";
  const sort = view.sortByFields.nodes[0];
  return JSON.stringify([
    view.name,
    layout,
    view.filter ?? "",
    view.configuration.visibleFields.nodes.map((field) => field.name).toSorted(),
    firstName(view.groupByFields),
    layout === "board" ? firstName(view.verticalGroupByFields) : "",
    sort ? `${sort.field.name} ${sort.direction.toLowerCase()}` : "",
  ]);
}

/**
 * The items the board should have: every roadmap issue but the dropped ones, every open issue
 * that is no part, and what people reported, open or not.
 */
export function wantedItems(
  roadmap: { number: number; issue: RoadmapIssue }[],
  repositoryIssues: RepositoryIssue[],
  board: Map<number, BoardItem>,
): WantedItem[] {
  const byNumber = new Map(repositoryIssues.map((issue) => [issue.number, issue]));
  const wanted: WantedItem[] = [];
  const roadmapNumbers = new Set<number>();
  /** The Status of an item that has none in the plan: a person's choice, until it is closed. */
  const ownStatus = (number: number, first: string): string | undefined => {
    if (byNumber.get(number)?.state === "CLOSED") {
      return closedItemStatus;
    }
    return board.get(number)?.values.Status ? undefined : first;
  };
  for (const { number, issue } of roadmap) {
    roadmapNumbers.add(number);
    if (!issue.isOnBoard) {
      continue;
    }
    wanted.push({
      number,
      values: {
        Area: issue.area || undefined,
        Target: issue.milestone,
        Status: issue.status ?? ownStatus(number, newItemStatus),
      },
    });
  }
  for (const issue of repositoryIssues) {
    const labels = issue.labels.map((label) => label.name);
    const isReport = labels.some((label) => reportLabels.includes(label));
    if (
      roadmapNumbers.has(issue.number) ||
      labels.includes(partLabel) ||
      (issue.state === "CLOSED" && !isReport && !board.has(issue.number))
    ) {
      continue;
    }
    const task = boardTasks.find((candidate) => candidate.number === issue.number);
    const current = board.get(issue.number)?.values ?? {};
    const milestone = milestones.find(({ title }) => title === issue.milestone?.title);
    const area = areas.find((candidate) => labels.includes(candidate.label));
    wanted.push({
      number: issue.number,
      values: {
        Area: current.Area ? undefined : (task?.area ?? area?.name),
        Target: current.Target ? undefined : (task?.target ?? milestone?.title),
        Status: ownStatus(issue.number, task?.status ?? newItemStatus),
        [reportedField]: isReport ? issue.createdAt.slice(0, 10) : undefined,
      },
    });
  }
  return wanted;
}

/** Syncs the board; `roadmap` has every roadmap issue that exists, with its number. */
export function syncBoard(
  options: BoardSyncOptions,
  roadmap: { number: number; issue: RoadmapIssue }[],
  repositoryIssues: RepositoryIssue[],
): BoardSyncSummary {
  const { gh, dryRun, log, pause } = options;
  const change = (query: string, variables: Record<string, unknown> = {}) => {
    callGraphql(gh, query, variables);
    pause();
  };

  function findOrCreateProject(): ProjectInfo | null {
    if (existsSync(options.projectPath)) {
      return JSON.parse(readFileSync(options.projectPath, "utf8")) as ProjectInfo;
    }
    log(`create project: ${projectTitle} (${projectOwner})`);
    if (dryRun) {
      return null;
    }
    const { number, id, url } = JSON.parse(
      gh([
        "project",
        "create",
        "--owner",
        projectOwner,
        "--title",
        projectTitle,
        "--format",
        "json",
      ]),
    ) as ProjectInfo;
    // Kept at once, so a run that stops later never makes a second board.
    writeFileSync(options.projectPath, `${JSON.stringify({ number, id, url }, null, 2)}\n`);
    return { number, id, url };
  }

  function readSettings(project: ProjectInfo): BoardSettings {
    return callGraphql<{ organization: { projectV2: BoardSettings } }>(gh, settingsQuery, {
      owner: projectOwner,
      number: project.number,
    }).organization.projectV2;
  }

  /** Before any item is added: a new board's workflows would add every part with its task. */
  function removeWorkflows(settings: BoardSettings | null): void {
    for (const workflow of settings?.workflows.nodes ?? []) {
      if (unwantedWorkflows.includes(workflow.name)) {
        log(`delete project workflow: ${workflow.name}`);
        if (!dryRun) {
          change(deleteWorkflowMutation, { workflowId: workflow.id });
        }
      }
    }
  }

  function syncTexts(project: ProjectInfo | null, settings: BoardSettings | null): void {
    const isSame =
      settings?.title === projectTitle &&
      settings.shortDescription === projectDescription &&
      settings.readme?.trim() === projectReadme.trim() &&
      settings.public;
    if (!isSame) {
      log("update project title, description, README and visibility");
      if (!dryRun && project) {
        change(updateProjectMutation, {
          projectId: project.id,
          title: projectTitle,
          description: projectDescription,
          readme: projectReadme,
        });
      }
    }
    const isLinked = settings?.repositories.nodes.some(
      ({ nameWithOwner }) => nameWithOwner === repository,
    );
    if (!isLinked) {
      log(`link project to ${repository}`);
      if (!dryRun && project) {
        const [, repositoryName = ""] = repository.split("/");
        const number = String(project.number);
        gh(["project", "link", number, "--owner", projectOwner, "--repo", repositoryName]);
      }
    }
  }

  /**
   * Creates the fields that are missing and gives the others the wanted options. An option
   * that exists is sent back with its id, so no item loses its value, and an option that is
   * only on the board stays, at the end.
   */
  function syncFields(project: ProjectInfo | null, settings: BoardSettings | null): boolean {
    let hasChanged = false;
    for (const wanted of singleSelectFields) {
      const field = settings?.fields.nodes.find((candidate) => candidate.name === wanted.name);
      if (!field) {
        log(`create project field: ${wanted.name}`);
        hasChanged = true;
        if (!dryRun && project) {
          change(createFieldMutation, {
            projectId: project.id,
            name: wanted.name,
            options: wanted.options,
          });
        }
        continue;
      }
      const current = (field.options ?? []).map(({ id, name, color, description }) => ({
        id,
        name,
        color,
        description,
      }));
      const wantedOptions = [
        ...wanted.options.map((option) => {
          const existing = current.find((candidate) => candidate.name === option.name);
          return existing ? { ...existing, ...option } : option;
        }),
        ...current.filter(({ name }) => !wanted.options.some((option) => option.name === name)),
      ];
      if (JSON.stringify(wantedOptions) === JSON.stringify(current)) {
        continue;
      }
      log(`update options of project field: ${wanted.name}`);
      hasChanged = true;
      if (!dryRun) {
        change(updateFieldMutation, { fieldId: field.id, options: wantedOptions });
      }
    }
    if (!settings?.fields.nodes.some((field) => field.name === reportedField)) {
      log(`create project field: ${reportedField}`);
      hasChanged = true;
      if (!dryRun && project) {
        change(createDateFieldMutation, { projectId: project.id, name: reportedField });
      }
    }
    return hasChanged;
  }

  /**
   * A view's place is the order in which the views were made, and GitHub's API cannot change
   * how a view groups. So the views before the first difference stay, and the rest are made
   * again. The old ones go last, since a board always has a view.
   */
  function syncViews(project: ProjectInfo | null, settings: BoardSettings | null): void {
    const existing = settings?.views.nodes ?? [];
    const firstDifference = boardViews.findIndex((view, index) => {
      const node = existing[index];
      return !node || describeViewNode(node) !== describeWantedView(view);
    });
    const keptCount = firstDifference < 0 ? boardViews.length : firstDifference;
    const fieldIds = new Map(settings?.fields.nodes.map((field) => [field.name, field.databaseId]));
    const fieldIdOf = (name: string) => {
      const fieldId = fieldIds.get(name);
      if (fieldId === undefined) {
        throw new Error(`The board has no field "${name}"`);
      }
      return fieldId;
    };
    for (const view of boardViews.slice(keptCount)) {
      log(`create project view: ${view.name}`);
      if (dryRun || !project) {
        continue;
      }
      postJson(gh, `orgs/${projectOwner}/projectsV2/${project.number}/views`, {
        name: view.name,
        layout: view.layout,
        filter: view.filter,
        visible_fields: view.visibleFields.map(fieldIdOf),
        ...(view.groupBy ? { group_by: [fieldIdOf(view.groupBy)] } : {}),
        ...(view.columnsBy ? { vertical_group_by: [fieldIdOf(view.columnsBy)] } : {}),
        ...(view.sortBy
          ? { sort_by: [[fieldIdOf(view.sortBy.field), view.sortBy.direction]] }
          : {}),
      });
      pause();
    }
    for (const view of existing.slice(keptCount)) {
      log(`delete project view: ${view.name}`);
      if (!dryRun) {
        change(deleteViewMutation, { viewId: view.id });
      }
    }
  }

  function syncStatusUpdate(project: ProjectInfo | null, settings: BoardSettings | null): void {
    const isPosted = settings?.statusUpdates.nodes.some(
      (update) => update.status === statusUpdate.status && update.body === statusUpdate.body,
    );
    if (isPosted) {
      return;
    }
    log(`post project status update: ${statusUpdate.status}`);
    if (!dryRun && project) {
      change(statusUpdateMutation, { projectId: project.id, ...statusUpdate });
    }
  }

  /** Every issue on the board, by its number. */
  function readItems(project: ProjectInfo | null): Map<number, BoardItem> {
    if (!project) {
      return new Map();
    }
    const list = JSON.parse(
      gh([
        "project",
        "item-list",
        String(project.number),
        "--owner",
        projectOwner,
        "--limit",
        "5000",
        "--format",
        "json",
      ]),
    ) as {
      items: {
        id: string;
        labels?: string[];
        content?: { number?: number; type?: string };
        [field: string]: unknown;
      }[];
    };
    const items = new Map<number, BoardItem>();
    for (const item of list.items) {
      if (item.content?.type !== "Issue" || item.content.number === undefined) {
        continue;
      }
      const values: Record<string, string> = {};
      for (const name of [...singleSelectFields.map((field) => field.name), reportedField]) {
        const value = item[name.toLowerCase()];
        if (typeof value === "string") {
          values[name] = value;
        }
      }
      items.set(item.content.number, { id: item.id, labels: item.labels, values });
    }
    return items;
  }

  function removeParts(project: ProjectInfo | null, board: Map<number, BoardItem>): number {
    const parts = [...board].filter(([, item]) => item.labels?.includes(partLabel));
    for (const [number, item] of parts) {
      log(`remove part from board: #${number}`);
      board.delete(number);
      if (!dryRun && project) {
        change(
          `mutation RemoveItem { deleteProjectV2Item(input: { projectId: "${project.id}", itemId: "${item.id}" }) { deletedItemId } }`,
        );
      }
    }
    return parts.length;
  }

  function addItems(
    project: ProjectInfo | null,
    board: Map<number, BoardItem>,
    wanted: WantedItem[],
  ): number {
    const issueIds = new Map(repositoryIssues.map((issue) => [issue.number, issue.id]));
    const missing = wanted.map(({ number }) => number).filter((number) => !board.has(number));
    for (const batch of inBatches(missing, addBatchSize)) {
      log(`add to board: ${batch.map((number) => `#${number}`).join(", ")}`);
      if (dryRun || !project) {
        continue;
      }
      const parts = batch.map((number) => {
        const issueId = issueIds.get(number);
        if (!issueId) {
          throw new Error(`GitHub has no issue #${number}`);
        }
        return `i${number}: addProjectV2ItemById(input: { projectId: "${project.id}", contentId: "${issueId}" }) { item { id } }`;
      });
      const added = callGraphql<Record<string, { item: { id: string } }>>(
        gh,
        `mutation AddItems { ${parts.join("\n")} }`,
      );
      for (const number of batch) {
        const itemId = added[`i${number}`]?.item.id;
        if (itemId) {
          board.set(number, { id: itemId, values: {} });
        }
      }
      pause();
    }
    return missing.length;
  }

  /** Sets the values that differ and returns how many items had one. */
  function setValues(
    project: ProjectInfo | null,
    settings: BoardSettings | null,
    board: Map<number, BoardItem>,
    wanted: WantedItem[],
  ): number {
    const changes = wanted
      .map(({ number, values }) => ({
        number,
        values: Object.entries(values).filter(
          (entry): entry is [string, string] =>
            entry[1] !== undefined && board.get(number)?.values[entry[0]] !== entry[1],
        ),
      }))
      .filter(({ values }) => values.length > 0);
    for (const batch of inBatches(changes, valueBatchSize)) {
      const parts: string[] = [];
      for (const { number, values } of batch) {
        log(`set board fields #${number}: ${values.map((pair) => pair.join(" ")).join(", ")}`);
        if (dryRun || !project) {
          continue;
        }
        for (const [name, valueName] of values) {
          const field = settings?.fields.nodes.find((candidate) => candidate.name === name);
          const option = field?.options?.find((candidate) => candidate.name === valueName);
          const itemId = board.get(number)?.id;
          const isDate = name === reportedField;
          if (!field || (!option && !isDate) || !itemId) {
            throw new Error(`The board cannot set ${name} "${valueName}" on #${number}`);
          }
          const value = option
            ? `singleSelectOptionId: "${option.id}"`
            : `date: ${JSON.stringify(valueName)}`;
          parts.push(
            `f${parts.length}: updateProjectV2ItemFieldValue(input: { projectId: "${project.id}", itemId: "${itemId}", fieldId: "${field.id}", value: { ${value} } }) { clientMutationId }`,
          );
        }
      }
      if (parts.length > 0) {
        change(`mutation SetValues { ${parts.join("\n")} }`);
      }
    }
    return changes.length;
  }

  const project = findOrCreateProject();
  let settings = project ? readSettings(project) : null;
  removeWorkflows(settings);
  syncTexts(project, settings);
  if (syncFields(project, settings) && project && !dryRun) {
    settings = readSettings(project);
  }
  syncViews(project, settings);
  const board = readItems(project);
  const boardItemsRemoved = removeParts(project, board);
  const wanted = wantedItems(roadmap, repositoryIssues, board);
  const boardItemsAdded = addItems(project, board, wanted);
  const boardItemsChanged = setValues(project, settings, board, wanted);
  syncStatusUpdate(project, settings);
  return { boardItemsAdded, boardItemsRemoved, boardItemsChanged };
}
