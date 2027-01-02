// Every feature of the Browser and the Self-Hosted edition, side by side, for the landing page's
// comparison. Taken from docs/wiki and CHANGELOG.md: a row is here once it works. The app on this
// site is always the newest; a server is the shown release, so a feature merged after it has
// `mergedAfter`, and changes by itself with the next release. Pure data and logic.

/** Yes, no, or a few words where yes or no says too little. */
export type ComparisonValue = boolean | string;

export type ComparedFeature = {
  name: string;
  browser: ComparisonValue;
  server: ComparisonValue;
};

export type FeatureGroup = { name: string; features: ComparedFeature[] };

type FeatureSource = ComparedFeature & {
  /** The release before the one that brings it to a server. */
  mergedAfter?: string;
};

/** What a server without the feature yet says in place of its value. */
export const inNextReleaseText = "Next release";

const inBoth = (...names: string[]): FeatureSource[] =>
  names.map((name) => ({ name, browser: true, server: true }));

const onServer = (...names: string[]): FeatureSource[] =>
  names.map((name) => ({ name, browser: false, server: true }));

const differs = (
  name: string,
  browser: ComparisonValue,
  server: ComparisonValue,
): FeatureSource => ({ name, browser, server });

const mergedAfter = (version: string, features: FeatureSource[]): FeatureSource[] =>
  features.map((feature) => ({ ...feature, mergedAfter: version }));

const groupSources: readonly { name: string; features: FeatureSource[] }[] = [
  {
    name: "The basics",
    features: [
      differs("Price", "Free", "Free"),
      differs("Runs on", "Your browser", "Your server"),
      differs("Account", "Not needed", "One each"),
      differs("Diagrams are kept in", "Browser or files", "Your database"),
      differs("People on one diagram", "One", "Many, live"),
      differs("Draw without signing in", true, "Playground"),
      differs("Install the app, and start it without a network", true, false),
      ...inBoth(
        "Open source under the Apache License 2.0",
        "No limit on the number of tables",
        "Keep editing when the connection drops",
        "Light and dark theme",
        "Works with the keyboard alone",
        "Names and announcements for screen readers",
      ),
    ],
  },
  {
    name: "Working together",
    features: [
      ...onServer(
        "Several people edit one diagram at once",
        "Avatars of everybody who is here",
        "Pointers and selections of the others",
        "Write the code together, with everyone's cursor",
        "A notice when two changes meet",
        "Undo takes back only your own changes",
        "Discussions on a table, a group, a note or the diagram",
        "Mention people in a discussion",
        "Resolve and reopen discussions",
        "Badges on the canvas where people are talking",
        "Unread marks and links to a discussion",
      ),
      ...mergedAfter(
        "0.1.0-beta.4",
        onServer("Threads pinned on the canvas, free or on a table or group"),
      ),
      ...onServer(
        "Teams, with owners, admins and members",
        "Groups inside a team, with a default level",
        "Folders for diagrams",
        "Diagrams shared with me, and stars",
        "Move a diagram between you and your teams",
      ),
      ...mergedAfter("0.1.0-beta.3", onServer("Your own photo in place of initials")),
      ...mergedAfter(
        "0.1.0-beta.4",
        onServer("Follow a person through the diagram", "Draw for each other while presenting"),
      ),
    ],
  },
  {
    name: "Sharing and access",
    features: [
      differs("Snapshot link to a copy of the diagram", true, "Playground"),
      ...onServer(
        "Levels: view, comment, edit, manage access",
        "Give access to people and groups",
        "Guests on a single diagram",
        "Public link that anyone can open",
        "Public documentation and history",
        "Picture of the diagram for a README",
        "Embed a public diagram or its docs in a page",
        "Embed a private diagram, with sign-in",
        "Snapshot links that expire",
      ),
    ],
  },
  {
    name: "Canvas",
    features: [
      ...inBoth(
        "Pan, zoom and fit to view",
        "Minimap",
        "Search tables and columns",
        "Command palette",
        "Automatic layout",
        "Snap to grid and alignment guides",
        "Arrange and distribute tables",
        "Select several tables with a box",
        "Copy and paste, also between diagrams",
        "Undo and redo",
        "Groups with a name and a color",
        "Sticky notes in 8 colors and 4 sizes",
        "Focus on the tables linked to the selection",
        "Show every column, only keys or only names",
        "Show comments on the canvas",
        "Collapse and lock tables",
        "Right-click menus",
        "Full screen",
      ),
      ...mergedAfter(
        "0.1.0-beta.4",
        inBoth("The documentation in the command palette", "A guided tour on an example"),
      ),
    ],
  },
  {
    name: "Tables and columns",
    features: inBoth(
      "Table colors, 12 of them",
      "Comments on tables and columns",
      "Schemas on PostgreSQL and SQL Server",
      "Types of each database, with search",
      "Array types on PostgreSQL",
      "Defaults, nullable and unsigned",
      "Auto increment and identity, with seed and step",
      "Enums, shared between columns on PostgreSQL",
      "Primary keys and unique keys",
      "Indexes on one or several columns",
      "Check constraints on columns and tables",
      "Column templates: id, timestamps, soft delete",
      "Type a whole table without the mouse",
      "Reorder columns by dragging",
    ),
  },
  {
    name: "Relationships",
    features: inBoth(
      "Draw a relationship from column to column",
      "One click for a suggested foreign key",
      "One-to-one, one-to-many and many-to-one",
      "Optional and required ends",
      "On delete and on update actions",
      "Line colors, 12 of them",
      "Crow's foot or label notation",
      "Shape a line by hand, tidy or reset it",
    ),
  },
  {
    name: "Code mode",
    features: inBoth(
      "Write the schema as DBML",
      "Canvas and code side by side",
      "Code and canvas follow each other",
      "Your comments and spacing stay",
      "Suggestions while you type",
      "Mistakes listed with line and column",
      "Find and replace, folding and formatting",
      "Relationships on their own line or in the column",
      "Download the code, or copy a link to it",
    ),
  },
  {
    name: "Checks",
    features: inBoth(
      "Issues found while you draw",
      "Fix with one click",
      "Missing primary keys and indexes",
      "Foreign keys without a relationship",
      "Types that do not match",
      "What the chosen database would refuse",
    ),
  },
  {
    name: "Databases",
    features: inBoth(
      "MySQL",
      "MariaDB",
      "PostgreSQL",
      "SQLite",
      "SQL Server",
      "Switch a diagram to another database",
      "List of the types without an exact match",
    ),
  },
  {
    name: "Import",
    features: inBoth(
      "SQL dumps of all five databases",
      "Dumps from Supabase, Neon, PlanetScale and Amazon RDS",
      "DBML",
      "Rails schema.rb",
      "Diagram files",
      "A list of changes as JSON",
      "Paste, upload or drop a file",
      "From a public GitHub repository",
      "Review before anything changes",
      "Log of what was changed or left out",
      "Into a diagram that has tables already",
    ),
  },
  {
    name: "Export",
    features: [
      ...inBoth(
        "SQL of the diagram's database",
        "DBML",
        "JSON, the whole diagram",
        "Laravel migrations",
        "Laravel Blueprint",
        "AdonisJS migrations",
        "Markdown for AI",
        "Data dictionary as PDF",
        "Images: WebP, PNG, JPG and SVG",
        "The diagram as PDF",
        "Only a group or the selected tables",
      ),
      ...mergedAfter(
        "0.1.0-beta.4",
        inBoth(
          "PNG and SVG images that open as the diagram again",
          "One HTML file that opens the app with the diagram, for people without an account",
        ),
      ),
    ],
  },
  {
    name: "Documentation and presenting",
    features: [
      ...inBoth(
        "Documentation made from the diagram",
        "A page for each table, with search",
        "Links to a table or a column",
        "Download the documentation as PDF",
        "Present the canvas alone",
        "Laser pointer, pen, highlighter, arrows and text",
      ),
      ...mergedAfter("0.1.0-beta.3", inBoth("Move what you drew while presenting")),
    ],
  },
  {
    name: "Saving and versions",
    features: [
      ...inBoth(
        "Autosave",
        "Work restored after a crash or a closed tab",
        "Tag a version with a name and a note",
        "Compare versions on the canvas or as a list",
        "Restore a version",
        "Switch quickly between diagrams",
        "Make a copy, or add to another diagram",
      ),
      ...mergedAfter("0.1.0-beta.4", inBoth("Lock a finished diagram against changes by mistake")),
      differs("Every change saved at once, for everybody", false, true),
      differs("Diagrams on all your devices", "With a synced file", true),
      differs("Linked to a file on your computer", "Chrome and Edge", "Playground"),
      ...mergedAfter("0.1.0-beta.4", [
        differs("Merge a file that somebody else changed", "Chrome and Edge", "Playground"),
      ]),
      differs("See who tagged a version", false, true),
    ],
  },
  {
    name: "Templates, links and tools",
    features: inBoth(
      "Five complete templates to start from",
      "Links that open SQL, DBML or a GitHub file",
      "SQL to diagram and DBML to diagram pages",
      "SQL formatter for five databases",
      "Optimized view for very large diagrams",
      "Memory and performance panel",
    ),
  },
  {
    name: "AI and automation",
    features: [
      ...inBoth("Prompts that let any AI chat design a diagram"),
      ...mergedAfter("0.1.0-beta.3", [
        ...inBoth(
          "Ask any AI chat about your diagram",
          "Review an AI's changes before you apply them",
          "An AI agent in your browser reads and suggests (WebMCP)",
        ),
        ...onServer(
          "Ask an AI assistant in the editor, with your own provider",
          "Let the assistant review a schema, and apply its findings one by one",
          "API to list and read diagrams, with tokens",
          "API to make a diagram from SQL, DBML or JSON",
          "AI agents connect to list, read and make diagrams (MCP)",
          "Programs and AI agents propose changes, a person applies them",
        ),
      ]),
      ...mergedAfter(
        "0.1.0-beta.4",
        onServer("Use your own AI key for the assistant, or the one of the server"),
      ),
    ],
  },
  {
    name: "Running the server",
    features: onServer(
      "One Docker image for amd64 and arm64",
      "Docker Compose",
      "SQLite, with nothing to set up",
      "PostgreSQL, also for several servers",
      "Invite people by link or by email",
      "Public sign-up, if you want it",
      "Manage accounts, suspend people, several admins",
      "Single sign-on with OpenID Connect",
      "Fill teams from the groups of your provider",
      "Turn passwords off",
      "Audit log of the server and each team",
      "Audit log as CSV or JSON",
      "Emails for invitations, mentions and new messages",
      "Reset a password by email",
      "Playground without an account",
      "Check for new versions",
      "Health check for your monitoring",
    ),
  },
];

/** `1.2.0-beta.3` as numbers to compare in order; a stable release comes after all its betas. */
function versionNumbers(version: string): number[] {
  const [release = "", beta] = version.split("-beta.");
  return [...release.split(".").map(Number), beta === undefined ? Infinity : Number(beta)];
}

/** Whether one version comes after another. scripts/version.ts can only be loaded by the build. */
function isNewerVersion(version: string, otherVersion: string): boolean {
  const otherNumbers = versionNumbers(otherVersion);
  const difference = versionNumbers(version)
    .map((number, index) => [number, otherNumbers[index] ?? 0] as const)
    .find(([number, otherNumber]) => number !== otherNumber);
  return difference !== undefined && difference[0] > difference[1];
}

/** Whether the shown release is newer than the one the feature was merged after. */
function isReleased({ mergedAfter: earlierVersion }: FeatureSource, shownVersion: string): boolean {
  return earlierVersion === undefined || isNewerVersion(shownVersion, earlierVersion);
}

/** Whether a server of the shown release has the assistant and the MCP server. */
export function hasServerAi(shownVersion: string): boolean {
  return isNewerVersion(shownVersion, "0.1.0-beta.3");
}

/**
 * The groups as they are true for a server of the shown release. What only a server gets, and no
 * release has yet, is left out: nobody can use it.
 */
export function comparedFeatureGroups(shownVersion: string): FeatureGroup[] {
  return groupSources.map(({ name, features }) => ({
    name,
    features: features.flatMap((feature) => {
      const { browser, server } = feature;
      if (isReleased(feature, shownVersion)) {
        return [{ name: feature.name, browser, server }];
      }
      return browser === false ? [] : [{ name: feature.name, browser, server: inNextReleaseText }];
    }),
  }));
}
