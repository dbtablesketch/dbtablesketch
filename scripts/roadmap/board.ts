// What the project board looks like: its texts, fields, views and status update, and the tasks
// on it that are not in the plan docs. Data only; sync-board.ts puts it on GitHub.
import { areas, milestones, repository } from "./config";

/** The organization that owns the board. A repository's Projects tab lists only its owner's. */
export const projectOwner = "dbtablesketch";
export const projectTitle = "DBTableSketch roadmap";
export const projectDescription =
  "What is being built, what comes next and what is done in DBTableSketch, the free and open source database diagram tool.";

const repositoryUrl = `https://github.com/${repository}`;

export const projectReadme = `# DBTableSketch roadmap

[DBTableSketch](https://dbtablesketch.com) is a free and open source tool for database diagrams: draw tables on a canvas or write them as DBML. It comes in two forms, and both are free:

- **Browser**: the app on the website. It needs no account and no server.
- **Self-Hosted**: the same app on your own server, with accounts, teams and working together.

This board shows every planned feature, the larger tasks, and the bugs and requests people report.

## The views

| View | What it is for |
| --- | --- |
| **Now and next** | What is being built now, and what comes before the next release |
| **Roadmap by release** | Every feature by the release it belongs to: the next one first, then later ideas, then the past releases |
| **By area** | What is still open, by part of the app |
| **Bugs and requests** | What people reported or asked for, newest first |
| **Shipped** | Every finished feature, by release |

## What the Status means

- **Todo**: planned, and nobody works on it yet. With the target "Later" it is an idea for after 1.0.0.
- **In Progress**: being built or tested. Parts of it may already be in a beta.
- **Done**: finished and tested. The [changelog](${repositoryUrl}/blob/develop/CHANGELOG.md) says which version has it.

The bar next to a feature counts the finished parts of its work.

There are no dates here, and none are promised: a release comes out when it is ready. Plans can change.

## Report a bug or ask for something

- Something does not work: [report a bug](${repositoryUrl}/issues/new?template=bug_report.yml)
- Something is missing: [request a feature](${repositoryUrl}/issues/new?template=feature_request.yml)
- An idea to talk about: [Ideas in Discussions](${repositoryUrl}/discussions/categories/ideas), where others can vote for it
- A question: [Q&A in Discussions](${repositoryUrl}/discussions/categories/q-a)
- A security problem: [report it privately](${repositoryUrl}/security/advisories/new), never in an issue

Votes (a thumbs up on the first post) help to see what matters to people.
`;

export type OptionColor =
  "GRAY" | "BLUE" | "GREEN" | "YELLOW" | "ORANGE" | "RED" | "PINK" | "PURPLE";
export type WantedOption = { name: string; color: OptionColor; description: string };

/** Board Status values. The names are the ones GitHub gives a new board. */
export const statusOptions: WantedOption[] = [
  { name: "Todo", color: "GRAY", description: "Planned, not started yet" },
  { name: "In Progress", color: "YELLOW", description: "Being built or tested" },
  { name: "Done", color: "GREEN", description: "Finished and tested" },
];

const areaColors: OptionColor[] = ["BLUE", "GREEN", "PURPLE", "ORANGE", "PINK", "YELLOW", "RED"];

/** Releases in the order a visitor wants them: what is ahead, then the past, newest first. */
function releasesAheadFirst(): typeof milestones {
  const isAhead = (title: string) => title === "Later" || title.startsWith("1.");
  return [
    ...milestones.filter((milestone) => isAhead(milestone.title)),
    ...milestones.filter((milestone) => !isAhead(milestone.title)).reverse(),
  ];
}

/** The board's own fields and their options, in the order in which views group by them. */
export const singleSelectFields: { name: string; options: WantedOption[] }[] = [
  { name: "Status", options: statusOptions },
  {
    name: "Area",
    options: areas.map((area, index) => ({
      name: area.name,
      color: areaColors[index % areaColors.length] ?? "GRAY",
      description: "",
    })),
  },
  {
    name: "Target",
    options: releasesAheadFirst().map((milestone) => ({
      name: milestone.title,
      color: milestone.title === "Later" ? "GRAY" : "BLUE",
      description: milestone.description,
    })),
  },
];

/**
 * The day on which a bug or request was reported. GitHub has a Created field of its own, and
 * its API refuses it in a view (2027-01-02), so the sync fills this one.
 */
export const reportedField = "Reported";

export type BoardView = {
  name: string;
  layout: "table" | "board";
  filter: string;
  /** Field names. GitHub decides the order of the columns. */
  visibleFields: string[];
  groupBy?: string;
  /** The field whose values are the columns of a board. */
  columnsBy?: string;
  sortBy?: { field: string; direction: "asc" | "desc" };
};

/** The views in the order of their tabs; the first one is what a visitor sees. */
export const boardViews: BoardView[] = [
  {
    name: "Now and next",
    layout: "board",
    filter: "-status:Done -target:Later",
    visibleFields: ["Title", "Status", "Area", "Target", "Sub-issues progress"],
    columnsBy: "Status",
  },
  {
    name: "Roadmap by release",
    layout: "table",
    filter: "-no:target -label:bug,enhancement",
    visibleFields: ["Title", "Status", "Area", "Sub-issues progress"],
    groupBy: "Target",
  },
  {
    name: "By area",
    layout: "table",
    filter: "-status:Done -label:bug,enhancement",
    visibleFields: ["Title", "Status", "Target", "Sub-issues progress"],
    groupBy: "Area",
  },
  {
    name: "Bugs and requests",
    layout: "table",
    filter: "label:bug,enhancement",
    visibleFields: ["Title", "Status", "Labels", reportedField],
    sortBy: { field: reportedField, direction: "desc" },
  },
  {
    name: "Shipped",
    layout: "table",
    filter: "status:Done label:feature",
    visibleFields: ["Title", "Area", "Linked pull requests"],
    groupBy: "Target",
    sortBy: { field: "Area", direction: "asc" },
  },
];

/** Built-in workflows that would bring in what does not belong here: the parts of a task. */
export const unwantedWorkflows = ["Auto-add sub-issues to project"];

/** Issues with this label are parts of a task's work and never on the board. */
export const partLabel = "part";

/** Issues with one of these labels are what people report or ask for. */
export const reportLabels = ["bug", "enhancement"];

export type BoardTask = { number: number; area: string; target: string; status: string };

/**
 * Tasks with an issue of their own that the plan docs do not list. The values are for a field
 * that is still empty; afterwards a person moves the task on the board.
 */
export const boardTasks: BoardTask[] = [
  { number: 1596, area: "Core", target: "1.0.0: Stable release", status: "In Progress" },
  { number: 1603, area: "Distribution", target: "1.0.0: Stable release", status: "In Progress" },
  { number: 1616, area: "Distribution", target: "1.0.0: Stable release", status: "In Progress" },
  { number: 1619, area: "Website", target: "1.0.0: Stable release", status: "In Progress" },
];

/** The newest status update. A new text here is posted by the next sync; old ones stay. */
export const statusUpdate = {
  status: "ON_TRACK",
  body: "Four betas are out. Before 1.0.0 comes one last beta, and every feature is tested on each supported database and on Linux, macOS and Windows. 1.0.0 follows when those tests pass.",
};
