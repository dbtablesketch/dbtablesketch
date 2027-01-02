// An in-memory stand-in for the `gh` commands sync.ts uses, for tests (DR-07.3). It keeps
// labels, milestones, issues (open or closed) and one project board with its fields, views and
// workflows, and records every call that changes something, so a test can check that a second sync changes nothing.
import { readFileSync } from "node:fs";

type Label = { name: string; color: string; description: string };
type Milestone = { number: number; title: string; description: string };
type Issue = {
  number: number;
  title: string;
  body: string;
  milestone: string;
  labels: string[];
  isClosed: boolean;
};
type FieldOption = { id: string; name: string; color: string; description: string };
type Field = { id: string; databaseId: number; name: string; options?: FieldOption[] };
type View = {
  id: string;
  name: string;
  layout: string;
  filter: string;
  visibleFields: string[];
  groupBy: string[];
  columnsBy: string[];
  sortBy: { field: string; direction: string }[];
};
type Project = {
  number: number;
  id: string;
  title: string;
  shortDescription: string;
  readme: string;
  public: boolean;
  fields: Field[];
  views: View[];
  workflows: { id: string; name: string }[];
  repositories: string[];
  statusUpdates: { status: string; body: string }[];
};
type GraphqlVariables = {
  name?: string;
  title?: string;
  description?: string;
  readme?: string;
  status?: string;
  body?: string;
  fieldId?: string;
  viewId?: string;
  workflowId?: string;
  options?: { id?: string; name: string; color: string; description: string }[];
};

/** The fields every GitHub board has besides Status. */
const builtInFields = ["Title", "Labels", "Linked pull requests", "Sub-issues progress"];

export class FakeGh {
  labels: Label[] = [];
  milestones: Milestone[] = [];
  issues: Issue[] = [];
  project: Project | null = null;
  /** itemId -> fieldName -> option name */
  itemValues = new Map<string, Map<string, string>>();
  items = new Map<string, number>();
  changes: string[] = [];
  private nextId = 1;

  readonly run = (args: string[]): string => {
    const [first, second] = args;
    if (first === "label" && second === "list") {
      return JSON.stringify(this.labels);
    }
    if (first === "label" && second === "create") {
      return this.createLabel(args);
    }
    if (first === "api" && second === "graphql") {
      return this.graphql(args);
    }
    if (first === "api" && args.some((value) => value.endsWith("/views"))) {
      return this.createView(args);
    }
    if (first === "api") {
      return this.milestoneCall(args);
    }
    if (first === "project") {
      return this.projectCall(args);
    }
    if (first === "issue" && second === "create") {
      return this.createIssue(args);
    }
    if (first === "issue" && second === "edit") {
      return this.editIssue(args);
    }
    if (first === "issue" && second === "list") {
      return JSON.stringify(
        this.issues.map((issue) => ({
          id: `ISSUE_${issue.number}`,
          number: issue.number,
          state: issue.isClosed ? "CLOSED" : "OPEN",
          createdAt: "2027-01-02T10:00:00Z",
          labels: issue.labels.map((name) => ({ name })),
          milestone: issue.milestone ? { title: issue.milestone } : null,
        })),
      );
    }
    throw new Error(`fake gh does not know: ${args.join(" ")}`);
  };

  private option(name: string, color = "GRAY", description = ""): FieldOption {
    return { id: this.id("OPT"), name, color, description };
  }

  private field(name: string, options?: FieldOption[]): Field {
    return { id: this.id("FIELD"), databaseId: this.nextId, name, options };
  }

  private id(prefix: string): string {
    const id = `${prefix}_${this.nextId}`;
    this.nextId += 1;
    return id;
  }

  private createLabel(args: string[]): string {
    const name = args[2] ?? "";
    const label = { name, color: flag(args, "--color"), description: flag(args, "--description") };
    this.labels = [...this.labels.filter((existing) => existing.name !== name), label];
    this.changes.push(`label ${name}`);
    return "";
  }

  private milestoneCall(args: string[]): string {
    const method = args.includes("--method") ? flag(args, "--method") : "GET";
    const fields = Object.fromEntries(
      args
        .flatMap((value, index) => (args[index - 1] === "-f" ? [value] : []))
        .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]),
    );
    if (method === "GET") {
      return JSON.stringify(this.milestones);
    }
    if (method === "POST") {
      this.milestones.push({
        number: this.milestones.length + 1,
        title: fields.title ?? "",
        description: fields.description ?? "",
      });
      this.changes.push(`milestone create ${fields.title}`);
      return "{}";
    }
    const number = Number(
      args
        .find((value) => value.includes("/milestones/"))
        ?.split("/")
        .pop(),
    );
    const milestone = this.milestones.find((candidate) => candidate.number === number);
    if (milestone) {
      milestone.title = fields.title ?? milestone.title;
      milestone.description = fields.description ?? "";
    }
    this.changes.push(`milestone update ${number}`);
    return "{}";
  }

  private projectCall(args: string[]): string {
    const command = args[1];
    if (command === "create") {
      this.project = {
        number: 1,
        id: this.id("PVT"),
        title: flag(args, "--title"),
        shortDescription: "",
        readme: "",
        public: false,
        fields: [
          this.field(
            "Status",
            ["Todo", "In Progress", "Done"].map((name) => this.option(name)),
          ),
          ...builtInFields.map((name) => this.field(name)),
        ],
        views: [
          {
            id: this.id("VIEW"),
            name: "View 1",
            layout: "table",
            filter: "",
            visibleFields: ["Title", "Status"],
            groupBy: [],
            columnsBy: [],
            sortBy: [],
          },
        ],
        workflows: ["Item closed", "Auto-add sub-issues to project"].map((name) => ({
          id: this.id("WORKFLOW"),
          name,
        })),
        repositories: [],
        statusUpdates: [],
      };
      this.changes.push("project create");
      return JSON.stringify({
        number: 1,
        id: this.project.id,
        url: "https://example.com/project/1",
      });
    }
    if (command === "link") {
      this.project?.repositories.push(`${flag(args, "--owner")}/${flag(args, "--repo")}`);
      this.changes.push("project link");
      return "";
    }
    if (command === "item-list") {
      const items = [...this.items].map(([id, number]) => ({
        id,
        content: { number, type: "Issue" },
        labels: this.issues.find((issue) => issue.number === number)?.labels ?? [],
        ...Object.fromEntries(
          [...(this.itemValues.get(id) ?? [])].map(([fieldName, value]) => [
            fieldName.toLowerCase(),
            value,
          ]),
        ),
      }));
      return JSON.stringify({ items, totalCount: items.length });
    }
    throw new Error(`fake gh does not know: ${args.join(" ")}`);
  }

  /** The id a board item gets, as when a person or a workflow adds an issue. */
  addItemByHand(issueNumber: number): string {
    const itemId = this.id("ITEM");
    this.items.set(itemId, issueNumber);
    return itemId;
  }

  private createView(args: string[]): string {
    const project = this.boardOrThrow();
    const input = JSON.parse(readFileSync(flag(args, "--input"), "utf8")) as {
      name: string;
      layout: string;
      filter: string;
      visible_fields: number[];
      group_by?: number[];
      vertical_group_by?: number[];
      sort_by?: [number, string][];
    };
    const nameOf = (databaseId: number) => {
      const field = project.fields.find((candidate) => candidate.databaseId === databaseId);
      if (!field) {
        throw new Error(`fake gh: no field ${databaseId}`);
      }
      return field.name;
    };
    project.views.push({
      id: this.id("VIEW"),
      name: input.name,
      layout: input.layout,
      filter: input.filter,
      visibleFields: input.visible_fields.map(nameOf),
      groupBy: (input.group_by ?? []).map(nameOf),
      columnsBy: (input.vertical_group_by ?? []).map(nameOf),
      sortBy: (input.sort_by ?? []).map(([field, direction]) => ({
        field: nameOf(field),
        direction: direction.toUpperCase(),
      })),
    });
    this.changes.push(`view create ${input.name}`);
    return "{}";
  }

  private boardOrThrow(): Project {
    if (!this.project) {
      throw new Error("fake gh: no project");
    }
    return this.project;
  }

  private graphql(args: string[]): string {
    const { query, variables } = JSON.parse(readFileSync(flag(args, "--input"), "utf8")) as {
      query: string;
      variables: GraphqlVariables;
    };
    const operation = /^(?:query|mutation) (\w+)/.exec(query)?.[1] ?? "";
    return JSON.stringify({ data: this.runOperation(operation, query, variables) });
  }

  private runOperation(operation: string, query: string, variables: GraphqlVariables): unknown {
    const project = this.boardOrThrow();
    switch (operation) {
      case "BoardSettings": {
        return { organization: { projectV2: boardSettings(project) } };
      }
      case "CreateField": {
        const options = (variables.options ?? []).map((option) =>
          this.option(option.name, option.color, option.description),
        );
        project.fields.push(this.field(variables.name ?? "", options));
        this.changes.push(`field create ${variables.name}`);
        return {};
      }
      case "CreateDateField": {
        project.fields.push(this.field(variables.name ?? ""));
        this.changes.push(`field create ${variables.name}`);
        return {};
      }
      case "UpdateField": {
        // Like GitHub: the options sent replace the field's options; one sent with its id
        // keeps that id (and the item values that use it), one without an id is new.
        const field = project.fields.find((candidate) => candidate.id === variables.fieldId);
        if (!field) {
          throw new Error(`fake gh: no field ${variables.fieldId}`);
        }
        field.options = (variables.options ?? []).map((option) =>
          option.id
            ? { ...option, id: option.id }
            : this.option(option.name, option.color, option.description),
        );
        this.changes.push(`field options ${field.name}`);
        return {};
      }
      case "UpdateProject": {
        project.title = variables.title ?? "";
        project.shortDescription = variables.description ?? "";
        project.readme = variables.readme ?? "";
        project.public = true;
        this.changes.push("project texts");
        return {};
      }
      case "DeleteWorkflow": {
        project.workflows = project.workflows.filter(({ id }) => id !== variables.workflowId);
        this.changes.push("workflow delete");
        return {};
      }
      case "DeleteView": {
        project.views = project.views.filter(({ id }) => id !== variables.viewId);
        this.changes.push("view delete");
        return {};
      }
      case "PostStatusUpdate": {
        const { status = "", body = "" } = variables;
        project.statusUpdates.unshift({ status, body });
        this.changes.push("status update");
        return {};
      }
      case "RemoveItem": {
        this.items.delete(/itemId: "([^"]+)"/.exec(query)?.[1] ?? "");
        this.changes.push("item remove");
        return {};
      }
      case "AddItems": {
        const added = [...query.matchAll(/(i\d+): \w+\(.*?contentId: "ISSUE_(\d+)"/g)];
        return Object.fromEntries(
          added.map(([, alias = "", number]) => {
            this.changes.push(`item add #${number}`);
            return [alias, { item: { id: this.addItemByHand(Number(number)) } }];
          }),
        );
      }
      case "SetValues": {
        for (const [, itemId = "", fieldId, optionId, date] of query.matchAll(
          /itemId: "([^"]+)", fieldId: "([^"]+)", value: \{ (?:singleSelectOptionId: "([^"]+)"|date: "([^"]+)") \}/g,
        )) {
          const field = project.fields.find((candidate) => candidate.id === fieldId);
          const option = field?.options?.find((candidate) => candidate.id === optionId);
          const value = date ?? option?.name;
          if (field && value) {
            const values = this.itemValues.get(itemId) ?? new Map<string, string>();
            values.set(field.name, value);
            this.itemValues.set(itemId, values);
          }
        }
        this.changes.push("item fields");
        return {};
      }
      default: {
        throw new Error(`fake gh does not know the operation ${operation}`);
      }
    }
  }

  /** Adds an issue that is not from the plan, as a person or the adviser would. */
  addIssueByHand(labels: string[], isClosed = false): number {
    const number = this.issues.length + 1;
    this.issues.push({ number, title: "", body: "", milestone: "", labels, isClosed });
    return number;
  }

  private createIssue(args: string[]): string {
    const number = this.issues.length + 1;
    this.issues.push({
      number,
      title: flag(args, "--title"),
      body: readFileSync(flag(args, "--body-file"), "utf8"),
      milestone: flag(args, "--milestone"),
      labels: allFlags(args, "--label"),
      isClosed: false,
    });
    this.changes.push(`issue create #${number}`);
    return `https://github.com/example/repo/issues/${number}`;
  }

  private editIssue(args: string[]): string {
    const number = Number(args[2]);
    const issue = this.issues.find((candidate) => candidate.number === number);
    if (!issue) {
      throw new Error(`fake gh: no issue #${number}`);
    }
    issue.title = flag(args, "--title");
    issue.body = readFileSync(flag(args, "--body-file"), "utf8");
    issue.milestone = flag(args, "--milestone");
    issue.labels = [...new Set([...issue.labels, ...allFlags(args, "--add-label")])];
    this.changes.push(`issue edit #${number}`);
    return "";
  }

  isOnBoard(issueNumber: number): boolean {
    return [...this.items.values()].includes(issueNumber);
  }

  /** The value an issue's board item has for a field (Status, Area, Target). */
  fieldOf(issueNumber: number, fieldName: string): string | undefined {
    for (const [itemId, number] of this.items) {
      if (number === issueNumber) {
        return this.itemValues.get(itemId)?.get(fieldName);
      }
    }
    return undefined;
  }

  /** Closes an issue, as a merged pull request with a closing keyword would. */
  closeByHand(issueNumber: number): void {
    const issue = this.issues.find((candidate) => candidate.number === issueNumber);
    if (issue) {
      issue.isClosed = true;
    }
  }

  /** Removes an option from a board field and clears it on every item, as on an old board. */
  removeOptionByHand(fieldName: string, optionName: string): void {
    const field = this.project?.fields.find((candidate) => candidate.name === fieldName);
    if (field) {
      field.options = field.options?.filter((option) => option.name !== optionName);
    }
    for (const values of this.itemValues.values()) {
      if (values.get(fieldName) === optionName) {
        values.delete(fieldName);
      }
    }
  }

  /** Changes a board field by hand, as a person would on GitHub. */
  setFieldByHand(issueNumber: number, fieldName: string, value: string): void {
    for (const [itemId, number] of this.items) {
      if (number === issueNumber) {
        const values = this.itemValues.get(itemId) ?? new Map<string, string>();
        values.set(fieldName, value);
        this.itemValues.set(itemId, values);
      }
    }
  }
}

/** The board as the sync's settings query gets it. */
function boardSettings(project: Project): unknown {
  const named = (names: string[]) => ({ nodes: names.map((name) => ({ name })) });
  return {
    ...project,
    fields: { nodes: project.fields },
    views: {
      nodes: project.views.map((view) => ({
        id: view.id,
        name: view.name,
        layout: `${view.layout.toUpperCase()}_LAYOUT`,
        filter: view.filter,
        configuration: { visibleFields: named(view.visibleFields) },
        groupByFields: named(view.groupBy),
        verticalGroupByFields: named(view.columnsBy),
        sortByFields: {
          nodes: view.sortBy.map(({ field, direction }) => ({ direction, field: { name: field } })),
        },
      })),
    },
    workflows: { nodes: project.workflows },
    repositories: { nodes: project.repositories.map((nameWithOwner) => ({ nameWithOwner })) },
    statusUpdates: { nodes: project.statusUpdates },
  };
}

function flag(args: string[], name: string): string {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] ?? "") : "";
}

function allFlags(args: string[], name: string): string[] {
  return args.flatMap((value, index) => (args[index - 1] === name ? [value] : []));
}
