// The templates of common apps on the start page (TP-01): small, complete diagrams that open in
// the real editor as a diagram of one's own. A template is a `.dbts.json` file in `files/`, laid
// out once and saved; a new template is a new entry here. The cards read only this list: a
// document is in a chunk of its own, loaded when it is chosen (TP-01.6).
import type { Dialect } from "@dbtablesketch/core-protocol";

export type DiagramTemplateId = "online-shop" | "blog" | "project-tracker" | "booking" | "school";

export type DiagramTemplate = {
  /** The file's name without its extension. */
  id: DiagramTemplateId;
  /** The document's own name, which the new diagram gets too. */
  name: string;
  /** The line on the card. */
  summary: string;
  dialect: Dialect;
  tableCount: number;
  /** Loads the text of the template's `.dbts.json` file. */
  loadDocument: () => Promise<string>;
};

export const diagramTemplates: readonly DiagramTemplate[] = [
  {
    id: "online-shop",
    name: "Online shop",
    summary: "A catalog, orders, payments and warehouses, with every kind of object to try.",
    dialect: "postgresql",
    tableCount: 18,
    loadDocument: async () => (await import("./files/online-shop.dbts.json?raw")).default,
  },
  {
    id: "blog",
    name: "Blog",
    summary: "Posts with categories, tags and pictures, and comments that answer each other.",
    dialect: "postgresql",
    tableCount: 9,
    loadDocument: async () => (await import("./files/blog.dbts.json?raw")).default,
  },
  {
    id: "project-tracker",
    name: "Team project tracker",
    summary: "Projects with members and milestones, and tasks with subtasks and labels.",
    dialect: "postgresql",
    tableCount: 10,
    loadDocument: async () => (await import("./files/project-tracker.dbts.json?raw")).default,
  },
  {
    id: "booking",
    name: "Booking",
    summary: "Places with rooms to stay in, guests, bookings, payments and reviews.",
    dialect: "postgresql",
    tableCount: 9,
    loadDocument: async () => (await import("./files/booking.dbts.json?raw")).default,
  },
  {
    id: "school",
    name: "School",
    summary: "Teachers, courses and classes, and the students with their grades.",
    dialect: "mysql",
    tableCount: 10,
    loadDocument: async () => (await import("./files/school.dbts.json?raw")).default,
  },
];
