// The ten requests with which a person tries a real provider (D32 in docs/plans/04-decisions.md): two of
// each kind, always the same, so that two models or two versions of the instructions can be compared.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** A document as far as this script looks into it. */
export type DiagramDocument = {
  id: string;
  name: string;
  dialect: string;
  schema: { tables: { id: string; name: string }[] };
};

export type FixedRequest = {
  /** The folder of its results, after its number. */
  name: string;
  /** What the person asks. */
  text: string;
  /** The diagram it is about, a new copy each time. */
  readDocument: () => DiagramDocument;
  /** The names of the tables the person has selected. */
  selectedTables?: string[];
};

const repositoryFolder = join(import.meta.dir, "..", "..");

function readFixture(relativePath: string): DiagramDocument {
  return JSON.parse(readFileSync(join(repositoryFolder, relativePath), "utf8")) as DiagramDocument;
}

const emptyDiagram = (name: string, dialect: string) => (): DiagramDocument => ({
  ...readFixture("packages/file-format/fixtures/valid/empty.dbts.json"),
  name,
  dialect,
});

const onlineShop = () => readFixture("apps/web/tests/design-parity/fixtures/online-shop.dbts.json");

const library = () =>
  readFixture("crates/dbtablesketch-server/tests/fixtures/library-seven-tables.dbts.json");

export const fixedRequests: FixedRequest[] = [
  {
    name: "generate-clinic",
    text:
      "Design the database of a small clinic: patients, doctors with their specialties, " +
      "appointments with a status, prescriptions with several medicines each, and invoices.",
    readDocument: emptyDiagram("Clinic", "postgresql"),
  },
  {
    name: "generate-school",
    text:
      "I need a schema for a school: students, teachers, courses that run each term, who is " +
      "enrolled in which course, the lessons of a week and the grades.",
    readDocument: emptyDiagram("School", "mysql"),
  },
  {
    name: "add-returns",
    text:
      "Add returns: a customer can send back some of the items of an order, each with a reason, " +
      "and gets the money for them back.",
    readDocument: onlineShop,
  },
  {
    name: "add-reservations",
    text:
      "Members should be able to reserve a book that is lent out, and wait in line for it. Add " +
      "what is needed.",
    readDocument: library,
  },
  {
    name: "review-shop",
    text: "Review this schema. What is wrong or risky in it?",
    readDocument: onlineShop,
  },
  {
    name: "review-library",
    text: "Review this schema. What is wrong or risky in it?",
    readDocument: library,
  },
  {
    name: "explain-shop",
    text: "Explain how an order gets from the customer to their door in this schema.",
    readDocument: onlineShop,
  },
  {
    name: "explain-loans",
    text: "Explain these tables and how they belong together.",
    readDocument: library,
    selectedTables: ["books", "members", "loans"],
  },
  {
    name: "refactor-coupons",
    text:
      "A payment can have one coupon today. Change the schema so that one order can use several " +
      "coupons.",
    readDocument: onlineShop,
  },
  {
    name: "refactor-authors",
    text: "A book can have several authors. Change the schema for that.",
    readDocument: library,
  },
];
