import type { SearchPage } from "../search-pages";

export const dbmlEditor: SearchPage = {
  id: "dbml-editor",
  path: "/dbml-editor/",
  name: "DBML editor",
  title: "DBML Editor and Viewer, Free Online",
  description:
    "Write DBML and watch the ER diagram follow, or draw and get the DBML. Converts DBML to SQL and SQL to DBML. Free, open source, in your browser.",
  heading: "DBML editor with a live diagram",
  intro:
    "Type DBML on one side and see the tables on the other. It works the other way too: move to the canvas, add a column there, and the code has it. Your comments and blank lines stay where you put them.",
  ownStart: { label: "Paste your own DBML", appPage: "tools/dbml-to-diagram" },
  example: {
    title: "A cookbook in DBML, with a group and a note",
    description:
      "One relationship is written in its column and the other on a line of its own, since DBML allows both. TableGroup draws the area around two tables, and Note is a sticky note.",
    format: "dbml",
    dialect: "postgresql",
    fileName: "cookbook.dbml",
    text: `Table recipes {
  id integer [pk, increment]
  title varchar(120) [not null]
  minutes integer [note: 'From start to table']
}

Table ingredients {
  id integer [pk, increment]
  name varchar(80) [not null, unique]
}

// One row for each ingredient of a recipe
Table recipe_items {
  recipe_id integer [pk, ref: > recipes.id]
  ingredient_id integer [pk]
  amount varchar(40)
}

Ref: recipe_items.ingredient_id > ingredients.id [delete: restrict]

TableGroup cookbook [color: #3498DB] {
  recipes
  recipe_items
}

Note next_step {
  'Add a table for the steps of a recipe'
}`,
    tables: [
      {
        name: "recipes",
        color: "blue",
        left: 20,
        top: 46,
        width: 200,
        columns: [
          { name: "id", type: "integer", key: "primary" },
          { name: "title", type: "varchar(120)" },
          { name: "minutes", type: "integer" },
        ],
      },
      {
        name: "ingredients",
        color: "teal",
        left: 315,
        top: 210,
        width: 190,
        columns: [
          { name: "id", type: "integer", key: "primary" },
          { name: "name", type: "varchar(80)" },
        ],
      },
      {
        name: "recipe_items",
        color: "blue",
        left: 20,
        top: 210,
        width: 200,
        columns: [
          { name: "recipe_id", type: "integer", key: "primary" },
          { name: "ingredient_id", type: "integer", key: "primary" },
          { name: "amount", type: "varchar(40)" },
        ],
      },
    ],
    relationships: [
      { from: "recipe_items.recipe_id", to: "recipes.id" },
      { from: "recipe_items.ingredient_id", to: "ingredients.id" },
    ],
    groups: [
      {
        name: "cookbook",
        color: "blue",
        left: 2,
        top: 2,
        width: 250,
        height: 346,
        tableNames: ["recipes", "recipe_items"],
      },
    ],
    notes: [{ text: "Add a table for the steps of a recipe", left: 325, top: 54, width: 170 }],
  },
  steps: {
    title: "From DBML to SQL, and from SQL to DBML",
    description: "A diagram has both at any time, so neither way is a one-way street.",
    steps: [
      {
        title: "Write",
        description:
          "Open a diagram and choose Split. Suggestions appear for types, settings and column names, and a mistake is underlined and explained with its line.",
      },
      {
        title: "DBML to SQL",
        description:
          "Choose File > Export, then SQL. It is written for the database of the diagram, which you can switch in the status bar first: MySQL, MariaDB, PostgreSQL, SQL Server or SQLite.",
      },
      {
        title: "SQL to DBML",
        description:
          "Choose File > Import and paste the SQL. Its tables are added to the code as DBML, and what you wrote before stays. Download the code saves it as a .dbml file.",
      },
    ],
  },
  limits: {
    title: "Which parts of DBML are drawn",
    description:
      "What the diagram cannot show may still stand in your code. It is kept as you wrote it, with a notice, and does nothing.",
    keptTitle: "Drawn or kept with the diagram",
    kept: [
      "Tables, their header colors, and columns with all of pk, not null, unique, increment, default, check and note",
      "The four kinds of relationships: >, <, - and <>, also with optional sides",
      "Enums, indexes, and primary keys over several columns",
      "Table groups, sticky notes, and sample rows in records",
    ],
    leftOutTitle: "Not supported",
    leftOut: [
      "TablePartial, and tables that take columns from one",
      "DiagramView, Dep and Metadata",
      "use, reuse and import, which read other files",
      "Places on the canvas: DBML has no words for them, so a .dbml file is laid out anew",
    ],
  },
  questionsTitle: "Questions about writing DBML",
  questions: [
    {
      id: "dbml-viewer",
      question: "Can I use it as a DBML viewer?",
      answer:
        "Yes. Paste a .dbml file to see its diagram, or send somebody the code as a link: Copy DBML link is in the menu above the code. Whoever opens that link gets a diagram of their own and can read the code in it.",
      docsPath: "/docs/editor/links-and-tools/",
      docsLabel: "Links that open DBML",
    },
    {
      id: "canvas-changes-code",
      question: "What does a change on the canvas do to my code?",
      answer:
        "Only the lines of what you changed are written again. If you delete a table, its block goes, with the comments inside it and right above it.",
      docsPath: "/docs/editor/code-mode/",
      docsLabel: "How code and canvas follow each other",
    },
    {
      id: "learn-dbml",
      question: "I have never written DBML. Where do I start?",
      answer:
        "With two lines: Table and a name, then a column and its type in braces. A new diagram has a comment on top of its code that shows the rest by example, and the docs have a sample of every part.",
      docsPath: "/docs/reference/dbml/",
      docsLabel: "DBML syntax with examples",
    },
  ],
  docsPages: [
    { docsPath: "/docs/editor/export/", label: "Every export format" },
    { docsPath: "/docs/editor/keyboard-shortcuts/", label: "Shortcuts in the code" },
  ],
  related: ["sql-to-er-diagram", "ai-er-diagram"],
  relatedExample: "blog",
};
