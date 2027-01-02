// The slides of the landing page's slideshow: real screenshots of the editor with the Online shop
// template, each relationship line in the color of the table it points to, as `public/landing/<id>-light.webp` and `<id>-dark.webp`, 2160 by 1290 pixels.
// Take them again when the editor's look changes.

export type ShowcaseSlide = {
  id: string;
  /** The tab's label. */
  label: string;
  title: string;
  description: string;
  /** What the screenshot shows, for people who cannot see it. */
  imageDescription: string;
  /** The part that stays in view where phones crop the picture (CSS object-position). */
  focus: string;
  /** Whether only a server has it; the app on this site has everything else. */
  isServerOnly?: boolean;
  /** How long it shows before the next one. */
  durationMs: number;
};

const durationMs = 6000;

export const showcaseSlides: readonly ShowcaseSlide[] = [
  {
    id: "canvas",
    label: "Canvas",
    title: "The whole schema on one canvas",
    description:
      "Tables in groups, notes, and relationship lines in 12 colors, so you can follow each one.",
    imageDescription:
      "The editor with 18 tables in four groups, joined by relationship lines in different colors, and the list of tables on the left.",
    focus: "60% 50%",
    durationMs,
  },
  {
    id: "tables",
    label: "Tables",
    title: "Shape every column in place",
    description:
      "Set names, types, keys, defaults and indexes in the side panel, and the table on the canvas changes with you.",
    imageDescription:
      "The orders table open in the side panel, with a row to edit each column, its status values and its indexes, and the same table selected on the canvas.",
    focus: "0% 50%",
    durationMs,
  },
  {
    id: "code",
    label: "Code",
    title: "Canvas and code, side by side",
    description:
      "Split shows the DBML beside the diagram. Select a table on one side and find it on the other.",
    imageDescription:
      "Split view: the DBML of the orders table on the left, and the same table selected on the canvas.",
    focus: "18% 50%",
    durationMs,
  },
  {
    id: "issues",
    label: "Checks",
    title: "Mistakes found while you draw",
    description:
      "A foreign key without an index, a table without a primary key, a missing relationship: fix each one with a click.",
    imageDescription:
      "The Issues panel beside the canvas, with three warnings and a button to fix each.",
    focus: "100% 50%",
    durationMs,
  },
  {
    id: "docs",
    label: "Docs",
    title: "Documentation you never write twice",
    description:
      "Every table with its types, keys and comments, made from the diagram. Search it, or download it as a PDF.",
    imageDescription:
      "The documentation page of the products table: its columns with type, default, key and comment.",
    focus: "55% 50%",
    durationMs,
  },
  {
    id: "import",
    label: "Import",
    title: "Start from the schema you have",
    description:
      "Paste SQL or DBML, upload a file, or fetch one from a public GitHub repository. Review it before anything changes.",
    imageDescription:
      "The Import dialog over the diagram, with the choices Paste text, Upload a file and GitHub, and the SQL of two gift card tables pasted in.",
    focus: "50% 50%",
    durationMs,
  },
  {
    id: "export",
    label: "Export",
    title: "Take it with you",
    description: "SQL, migrations, DBML, images and documents, all from one menu.",
    imageDescription:
      "The File menu open at Export, listing SQL for five databases, images, code and documents.",
    focus: "22% 50%",
    durationMs,
  },
];

/** A server of one's own (0.1.0-beta.3 in Docker), with a team of five example people. */
export const serverSlides: readonly ShowcaseSlide[] = [
  {
    id: "server-live",
    label: "Live",
    title: "Everyone on the same canvas",
    description:
      "See who is here and where they point. Each change shows up for everybody as it is made.",
    imageDescription:
      "The editor on a server: the avatars of Shibbir and Raihan in the top bar, and on the canvas their pointers and what each of them has selected.",
    focus: "52% 50%",
    isServerOnly: true,
    durationMs,
  },
  {
    id: "server-code",
    label: "Live code",
    title: "Write the schema together",
    description:
      "Everyone's cursor shows in the DBML too, with their name, and the diagram follows what each of you types.",
    imageDescription:
      "Split view on a server: the cursors of Shibbir and Raihan with their names in the DBML of the orders table, and the same table marked with both names on the canvas.",
    focus: "12% 50%",
    isServerOnly: true,
    durationMs,
  },
  {
    id: "server-access",
    label: "Access",
    title: "You decide who can do what",
    description:
      "Let people and groups view, comment or edit, invite a guest, or make a diagram public with a link.",
    imageDescription:
      "The Manage access dialog, with a level for everyone, for a group and for single people, an invited guest, and the choice between private and public.",
    focus: "50% 50%",
    isServerOnly: true,
    durationMs,
  },
  {
    id: "server-discussions",
    label: "Discuss",
    title: "Talk where the tables are",
    description:
      "Ask about a table, answer beside it, and resolve it once it is settled. Badges show where people are talking.",
    imageDescription:
      "A discussion about the orders table in the panel beside the canvas, with messages from Shibbir and Raihan.",
    focus: "100% 50%",
    isServerOnly: true,
    durationMs,
  },
  {
    id: "server-public",
    label: "Public link",
    title: "Show it to anyone, without an account",
    description:
      "Send a link. Visitors look around, open each table and read the docs, but change nothing.",
    imageDescription:
      "The page a visitor sees at a public link: the diagram marked View only, and the columns and indexes of the orders table beside it.",
    focus: "100% 50%",
    isServerOnly: true,
    durationMs,
  },
  {
    id: "server-embed",
    label: "Embed",
    title: "Live in your wiki and docs",
    description:
      "Put the diagram into any page that takes an embed. It follows every save, so nobody reads an old picture.",
    imageDescription:
      "A page of a team's handbook called The shop's database, with the whole diagram inside it, to move around and zoom.",
    focus: "0% 50%",
    isServerOnly: true,
    durationMs,
  },
];

/** The soft colors behind the slides: the cool ones among the app's table colors. */
export const glowColors = [
  "var(--table-blue)",
  "var(--table-sky)",
  "var(--table-cyan)",
  "var(--table-teal)",
] as const;

/** A random glow color, never the one before it; `random` is from 0 up to 1, as Math.random gives. */
export function nextGlowColor(previousColor: string | null, random: number): string {
  const otherColors = glowColors.filter((color) => color !== previousColor);
  return otherColors[Math.floor(random * otherColors.length)]!;
}

/**
 * How many places a slide is from the shown one, the short way round: 0 is shown, -1 stands on its
 * left and 1 on its right.
 */
export function slideOffset(slideIndex: number, shownIndex: number, slideCount: number): number {
  const ahead = (slideIndex - shownIndex + slideCount) % slideCount;
  return ahead > slideCount / 2 ? ahead - slideCount : ahead;
}
