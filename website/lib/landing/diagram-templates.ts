// The templates on the app's start page, as the landing page shows them. diagram-templates.test.ts
// checks them against the app's own list and drawings, so neither can drift.
import templateDrawingsFile from "./template-drawings.json" with { type: "json" };

export type LandingTemplate = {
  id: string;
  name: string;
  summary: string;
  databaseName: string;
  tableCount: number;
};

export const diagramTemplates: readonly LandingTemplate[] = [
  {
    id: "online-shop",
    name: "Online shop",
    summary: "A catalog, orders, payments and warehouses, with every kind of object to try.",
    databaseName: "PostgreSQL",
    tableCount: 18,
  },
  {
    id: "blog",
    name: "Blog",
    summary: "Posts with categories, tags and pictures, and comments that answer each other.",
    databaseName: "PostgreSQL",
    tableCount: 9,
  },
  {
    id: "project-tracker",
    name: "Team project tracker",
    summary: "Projects with members and milestones, and tasks with subtasks and labels.",
    databaseName: "PostgreSQL",
    tableCount: 10,
  },
  {
    id: "booking",
    name: "Booking",
    summary: "Places with rooms to stay in, guests, bookings, payments and reviews.",
    databaseName: "PostgreSQL",
    tableCount: 9,
  },
  {
    id: "school",
    name: "School",
    summary: "Teachers, courses and classes, and the students with their grades.",
    databaseName: "MySQL",
    tableCount: 10,
  },
];

/** A template's boxes in diagram units, each as "<color> <x> <y> <width> <height>". */
export type TemplateDrawing = {
  width: number;
  height: number;
  groups: string[];
  tables: string[];
};

/** A copy of the app's `template-drawings.json`, by template id. */
export const templateDrawings: Record<string, TemplateDrawing> = templateDrawingsFile;

/** Reads a box the drawing holds as text; its color is one of the `--table-*` tokens. */
export function readDrawnBox(boxText: string) {
  const [color = "slate", ...sizes] = boxText.split(" ");
  const [x = 0, y = 0, width = 0, height = 0] = sizes.map(Number);
  return { color, x, y, width, height };
}
