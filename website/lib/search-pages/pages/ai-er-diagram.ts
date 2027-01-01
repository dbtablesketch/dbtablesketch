import { writePrompt } from "@dbtablesketch/core-protocol/link-prompts";

import { siteAddress } from "../../site-address";
import type { SearchPage } from "../search-pages";

/** What a person writes below the prompt's last line. */
const request =
  "A tool library. Neighbours borrow drills and ladders for a week. We own several of some tools, and I want to see what is overdue.";

export const aiErDiagram: SearchPage = {
  id: "ai-er-diagram",
  path: "/ai-er-diagram/",
  name: "AI ER diagram",
  title: "AI ER Diagram Generator with Your Own Chat",
  description:
    "Describe your app to the AI chat you already use and open its answer as an ER diagram. A free prompt to copy, and you look before anything is applied.",
  heading: "AI ER diagram generator, with the chat you already use",
  intro:
    "Describe what you are building, and get a database schema as a diagram you can edit. The AI is your own chat and not ours: you copy a prompt into it, and open the link it answers with.",
  ownStart: { label: "Get the prompt for your database", appPage: "tools/ai-prompts" },
  exampleText: {
    id: "prompt",
    place: "before-example",
    query: "SELECT prompt FROM ai_prompts;",
    title: "The prompt, with a request at its end",
    description: `This is the app's prompt for PostgreSQL, which tells any chat how to write the link. Its last line is the request, and yours goes there instead: "${request}"`,
    fileName: "Prompt for any AI chat",
    format: "plain",
    text: `${writePrompt("ddl", "postgresql", `${siteAddress}/app/`)}${request}`,
    copyLabel: "Copy the prompt",
  },
  example: {
    title: "An answer, and the diagram it opens",
    description:
      "A chat can answer that request with these four tables. Each drill has a label and is lent by itself, so tools and tool_items are two tables. A loan is overdue when due_on has passed and returned_on is empty.",
    format: "ddl",
    dialect: "postgresql",
    fileName: "The SQL in the answer",
    text: `CREATE TABLE tools (
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
name varchar(120) NOT NULL
);
CREATE TABLE tool_items (
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
tool_id bigint NOT NULL REFERENCES tools (id),
label varchar(20) NOT NULL UNIQUE
);
CREATE TABLE members (
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
name varchar(120) NOT NULL,
email varchar(255) NOT NULL UNIQUE
);
CREATE TABLE loans (
id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
item_id bigint NOT NULL REFERENCES tool_items (id),
member_id bigint NOT NULL REFERENCES members (id),
due_on date NOT NULL,
returned_on date
);`,
    tables: [
      {
        name: "tools",
        color: "blue",
        left: 10,
        top: 30,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "name", type: "varchar(120)" },
        ],
      },
      {
        name: "tool_items",
        color: "blue",
        left: 290,
        top: 30,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "tool_id", type: "bigint", key: "foreign" },
          { name: "label", type: "varchar(20)" },
        ],
      },
      {
        name: "members",
        color: "teal",
        left: 10,
        top: 190,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "name", type: "varchar(120)" },
          { name: "email", type: "varchar(255)" },
        ],
      },
      {
        name: "loans",
        color: "teal",
        left: 290,
        top: 190,
        width: 200,
        columns: [
          { name: "id", type: "bigint", key: "primary" },
          { name: "item_id", type: "bigint", key: "foreign" },
          { name: "member_id", type: "bigint", key: "foreign" },
          { name: "due_on", type: "date" },
          { name: "returned_on", type: "date" },
        ],
      },
    ],
    relationships: [
      { from: "tool_items.tool_id", to: "tools.id" },
      { from: "loans.item_id", to: "tool_items.id" },
      { from: "loans.member_id", to: "members.id" },
    ],
  },
  steps: {
    title: "From a sentence to a schema you keep",
    description: "The first answer is a draft. You go on by hand, or with the same chat.",
    steps: [
      {
        title: "Describe it",
        description:
          "Paste the prompt into your chat and write what your database is for. Say what you need to look up later, as in the request above: it decides which columns there are.",
      },
      {
        title: "Open the link",
        description:
          "The chat answers with a link that holds the whole schema. It opens as a new diagram, which is not saved until you choose Save.",
      },
      {
        title: "Ask for more",
        description:
          "In the diagram, choose AI > Take to your AI and write a question. Paste the chat's answer back and click Show changes: you see them on the canvas, and Apply makes them.",
      },
    ],
  },
  limits: {
    title: "What you decide, and what to watch",
    description:
      "An AI can be wrong in a way that looks right. That is why its changes are shown to you first.",
    keptTitle: "Stays in your hands",
    kept: [
      "An open diagram changes only when you click Apply, and one undo takes all of it back",
      "New parts are green in the review, changed ones amber and removed ones red",
      "What would be lost, such as a table or a column, is listed first",
      "The app sends nothing to a chat: you copy the text, and can read it first",
    ],
    leftOutTitle: "Good to know",
    leftOut: [
      "What you paste into a chat goes to the company that runs it",
      "A large schema does not fit into a link, so the chat gives a code block for File > Import",
      "You apply all changes of an answer or none of them",
      "An answer cannot rename the diagram, switch its database or edit sample rows",
    ],
  },
  questionsTitle: "Questions about ER diagrams with AI",
  questions: [
    {
      id: "whose-ai",
      question: "Which AI does it use?",
      answer:
        "Yours. Any chat that can write SQL will do, and this page runs no AI of its own. That also means no key to enter here and no credits to buy, but your chat may have a price or limits.",
      docsPath: "/docs/editor/links-and-tools/",
      docsLabel: "The prompts for a new diagram",
    },
    {
      id: "ai-changes-existing-diagram",
      question: "Can it work on a schema I already have?",
      answer:
        "Yes. Import the SQL, then use Take to your AI. The copied text has your tables and your question, for the whole diagram or only for the tables you selected.",
      docsPath: "/docs/ai-and-programs/your-own-ai/",
      docsLabel: "How to use your own AI",
    },
    {
      id: "check-ai-schema",
      question: "How do I check what the AI designed?",
      answer:
        "Look at the lines first: a missing one is a missing foreign key. Then open the Issues panel, which lists what your database would refuse and what is likely a mistake.",
      docsPath: "/docs/editor/issues/",
      docsLabel: "Problems the app finds",
    },
  ],
  docsPages: [
    { docsPath: "/docs/ai-and-programs/your-own-ai/", label: "The review of an answer" },
    { docsPath: "/docs/editor/links-and-tools/", label: "Links that hold a schema" },
  ],
  related: ["sql-to-er-diagram", "dbml-editor"],
  relatedExample: "booking",
};
