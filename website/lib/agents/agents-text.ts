// `/agents.md` (AL-02): what an agent needs to hand somebody a diagram as a link. The rules, the
// examples and the names of the databases are the prompts' own (AL-02.4), so a changed link format
// changes both. It says what works today, so the API and MCP have a part only while the site has
// their reference pages (AL-02.2).
import type { Dialect } from "@dbtablesketch/core-protocol";
import {
  dialectNames,
  driverOfDialect,
  encodingRules,
  exampleDbml,
  exampleKeyOfSeveralColumns,
  exampleText,
  explainedOperations,
  linkStart,
  longestChatLinkLength,
  longestLinkLength,
  writeLink,
  writtenLinkKinds,
  type WrittenLinkKind,
} from "@dbtablesketch/core-protocol/link-prompts";

import { tokenVariable } from "@dbtablesketch/core-protocol/agent-setup-texts";

import { repositoryUrl } from "../community-links";
import { exampleServerAddress } from "../reference/example-server";
import type { ReferencePage } from "../reference/reference-pages";
import { exampleSchemaFile } from "./example-schema-file";

const exampleDialect: Dialect = "postgresql";

type LinkKindTexts = { title: string; explanation: string; example: string };

const linkKinds: Record<WrittenLinkKind, LinkKindTexts> = {
  ddl: {
    title: "SQL",
    explanation:
      "CREATE TABLE statements of the database `driver` names. Foreign keys become relationships.",
    example: exampleText("ddl", exampleDialect),
  },
  dbml: {
    title: "DBML",
    explanation: "A schema written in DBML.",
    example: exampleDbml,
  },
  gh: {
    title: "A file on GitHub",
    explanation:
      "The address of a schema file in a public repository, or of the repository itself, where the schema file of Rails or Laravel is looked for. The person's browser asks GitHub for it.",
    example: `${repositoryUrl}/blob/develop/${exampleSchemaFile}`,
  },
  patch: {
    title: "A patch",
    explanation:
      "A whole diagram as JSON, with sticky notes and groups too. The next part says how to write one.",
    example: exampleText("patch", exampleDialect),
  },
};

const formatCount = (count: number): string => count.toLocaleString("en-US");

function linkKindSection(kind: WrittenLinkKind, appAddress: string): string[] {
  const { title, explanation, example } = linkKinds[kind];
  return [
    `### ${title}: \`#${kind}=\``,
    "",
    explanation,
    "",
    "```text",
    example,
    "```",
    "",
    "As a link:",
    "",
    "```text",
    writeLink(kind, exampleDialect, appAddress, example),
    "```",
    "",
  ];
}

/** The part on what somebody's own server has, for each reference page of the site (AL-02.2). */
const serverParts: Record<ReferencePage["path"], (pageAddress: string) => string[]> = {
  "/api/": (pageAddress) => [
    "## The REST API of a server",
    "",
    `Somebody's own server has a REST API at \`${exampleServerAddress}/v1\`, never this site. It lists and reads diagrams, makes new ones and takes proposals for changes. Send a token of the person, made at \`/settings/tokens\` there, as \`Authorization: Bearer <token>\`. Every route: <${pageAddress}>`,
    "",
  ],
  "/mcp/": (pageAddress) => [
    "## The MCP server",
    "",
    `Somebody's own server speaks MCP at \`${exampleServerAddress}/mcp\`, never this site. The person puts a token, made at \`/settings/tokens\` there, into the variable \`${tokenVariable}\`, and the agent's program sends it as \`Authorization: Bearer <token>\`. The settings and every tool: <${pageAddress}>`,
    "",
  ],
};

/**
 * The file for the site at `siteAddress`, which has no slash at its end, with a part for each of
 * its reference pages.
 */
export function buildAgentsText(
  siteAddress: string,
  referencePages: readonly ReferencePage[],
): string {
  const appAddress = `${siteAddress}/app/`;
  const drivers = Object.entries(driverOfDialect).map(
    ([dialect, driver]) => `- ${dialectNames[dialect as Dialect]}: \`${driver}\``,
  );
  const operations = explainedOperations(exampleDialect).map(
    ({ name, purpose }) => `- \`${name}\`: ${purpose}`,
  );
  return [
    "# DBTableSketch for agents",
    "",
    "> How to give somebody a database diagram as a link. DBTableSketch is an open source app for database diagrams, and the link itself holds the whole diagram.",
    "",
    "A link opens a new diagram that is not saved until the person saves it, and never changes one they have. A browser does not send what is behind the `#` to the app's server.",
    "",
    "## Write a link",
    "",
    "A link is the app's address, the database, one key and the encoded text, without a space:",
    "",
    "```text",
    `${linkStart("ddl", exampleDialect, appAddress)}<encoded text>`,
    "```",
    "",
    `The app of this site is at <${appAddress}>. On somebody's own server it is at that server's address, such as <https://your-server.example/>, and the same links work there.`,
    "",
    "The values of `driver`:",
    "",
    ...drivers,
    "",
    "How to encode the text:",
    "",
    ...encodingRules(),
    "",
    `A link may have at most ${formatCount(longestLinkLength)} characters. In a chat keep it under ${formatCount(longestChatLinkLength)}, since chats cut long links. For a larger schema give the person the text itself, to paste into File > Import of a new diagram.`,
    "",
    "## The kinds of links",
    "",
    "A link has one of these keys, and only one.",
    "",
    ...writtenLinkKinds.flatMap((kind) => linkKindSection(kind, appAddress)),
    "## Write a patch",
    "",
    `A patch is \`{"version":1,"ops":[...]}\`: operations that run in order on a new, empty diagram. Every operation and field is in its JSON Schema: <${siteAddress}/schema-patch-contract.json>. These are enough for most diagrams:`,
    "",
    ...operations,
    "",
    "What to keep to:",
    "",
    "- `enum.add` is for PostgreSQL alone.",
    "- You choose the ids, and no two objects have the same one, columns included.",
    "- An operation may only name ids that an operation before it has made.",
    `- \`primary_key\` is for a key of one column. A primary key of several columns is an index of the table, in \`indexes\` of \`table.add\`: \`${JSON.stringify([exampleKeyOfSeveralColumns])}\``,
    "- Leave places and sizes out, and the app lays the diagram out.",
    "- One operation that cannot be made, or one unknown field, and the link opens nothing.",
    "",
    ...referencePages.flatMap(({ path }) => serverParts[path](`${siteAddress}${path}`)),
    "## More",
    "",
    // Without the page's own address, which GitHub Pages answers with the app but status 404.
    `- Prompts with these rules for any chat: Tools > AI prompts in the app, <${appAddress}>`,
    `- The docs as text: <${siteAddress}/llms.txt>`,
    `- The source code: <${repositoryUrl}>`,
    "",
  ].join("\n");
}
