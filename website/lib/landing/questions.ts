// The questions people ask before they try the app, with the short answers the landing page gives.
// Each answer says what its docs page says (docs/wiki), and questions.test.ts checks that the page
// exists. What only a server has shows with a release alone (WS-07.9).
import { namesInSentence, supportedDatabases } from "./product-facts";

export type LandingQuestion = {
  id: string;
  question: string;
  answer: string;
  /** The docs page that says more, from the site's root: `/docs/editor/import/`. */
  docsPath: string;
  docsLabel: string;
};

type QuestionSource = LandingQuestion & {
  /** A question about a server of one's own. */
  isAboutServer?: boolean;
  /** What the answer goes on with once there is a server to run. */
  serverAnswer?: string;
};

const questionSources: readonly QuestionSource[] = [
  {
    id: "free",
    question: "Is DBTableSketch free?",
    answer:
      "Yes, with every feature, for everyone. There are no plans, no paid tiers and no limit on the number of diagrams. The code is open source under the Apache License 2.0.",
    docsPath: "/docs/",
    docsLabel: "What DBTableSketch is",
  },
  {
    id: "diagram-from-sql",
    question: "How do I make an ER diagram (ERD) from SQL?",
    answer:
      "Open a diagram, choose File > Import, and paste your SQL or choose a dump file. You see what was found before you add it, with the tables, columns, relationships and indexes counted. Your browser reads the text, so it is not uploaded.",
    docsPath: "/docs/editor/import/",
    docsLabel: "How to import a schema",
  },
  {
    id: "databases",
    question: "Which databases does it work with?",
    answer: `${namesInSentence(supportedDatabases, "and")}. Each diagram is for one of them. When you switch it to another, its types and defaults are converted, and one undo takes that back.`,
    docsPath: "/docs/editor/databases/",
    docsLabel: "How databases differ",
  },
  {
    id: "dbml",
    question: "What is DBML, and can I edit it here?",
    answer:
      "DBML is a short language for database schemas. Code mode is an editor for it: the diagram follows what you type, and the text follows what you change on the canvas.",
    docsPath: "/docs/reference/dbml/",
    docsLabel: "DBML with examples",
  },
  {
    id: "ai",
    question: "Can AI design my database schema?",
    answer:
      "Yes, with the AI chat you already use. Copy a prompt for a new diagram, or copy the open diagram with your question and paste the answer back. You review those changes on the canvas before you apply them.",
    docsPath: "/docs/ai-and-programs/your-own-ai/",
    docsLabel: "How to use your own AI",
  },
  {
    id: "where-diagrams-are",
    question: "Where are my diagrams kept?",
    answer:
      "In the app on this site, they stay on your computer: in the browser's storage, or in a file you choose. Clearing the browser's data deletes what is only there, so keep a file of anything that matters.",
    serverAnswer: "On a server of your own, they are in its database.",
    docsPath: "/docs/editor/saving/",
    docsLabel: "How diagrams are saved",
  },
  {
    id: "own-server",
    question: "Can I host it myself?",
    answer:
      "Yes. The Docker image holds the whole server: the app, its API and a database. People sign in, and their diagrams are saved on your server.",
    docsPath: "/docs/self-hosting/docker/",
    docsLabel: "How to run it with Docker",
    isAboutServer: true,
  },
  {
    id: "migrations",
    question: "Can I export migrations?",
    answer:
      "Yes, for Laravel and AdonisJS. You get a zip with one migration for each table, in the order the foreign keys need. For anything else, export the SQL of your database.",
    docsPath: "/docs/editor/export/",
    docsLabel: "Every export format",
  },
];

/** The questions as they are true with a release of the server, or without one. */
export function landingQuestions(hasServer: boolean): LandingQuestion[] {
  return questionSources
    .filter((source) => hasServer || source.isAboutServer !== true)
    .map(({ id, question, answer, serverAnswer, docsPath, docsLabel }) => ({
      id,
      question,
      answer: hasServer && serverAnswer !== undefined ? `${answer} ${serverAnswer}` : answer,
      docsPath,
      docsLabel,
    }));
}
