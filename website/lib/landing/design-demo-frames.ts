// The frames of the landing page's design demo ("Draw it or write it"): a table drawn on the
// canvas turns up in the code, then columns typed in the code turn up on the canvas. Plain data,
// so the component only shows a frame and waits for its time.

export type DemoColumn = { name: string; type: string; key?: "primary" | "foreign" };

export type DemoTable = { name: string; columns: readonly DemoColumn[] };

/** Which side the last change came from; null when both sides show the same. */
export type DemoDirection = "canvas-to-code" | "code-to-canvas" | null;

export type DemoFrame = {
  durationMs: number;
  direction: DemoDirection;
  /** The second table as the canvas has it, or null before it is drawn. */
  canvasTable: DemoTable | null;
  hasCanvasRelationship: boolean;
  /** The pointer on the board, or null while the code is being typed. */
  pointer: { left: number; top: number } | null;
  /** The columns the canvas marks as just changed. */
  changedColumns: readonly string[];
  /** The code after the users table, line by line. */
  codeLines: readonly string[];
  /** The lines of `codeLines` marked as just changed, by index. */
  changedLines: readonly number[];
  /** The line of `codeLines` the caret is at the end of, or null when nobody types. */
  caretLine: number | null;
};

/** The table both sides have from the start; its comment stays through every change. */
export const usersTable: DemoTable = {
  name: "users",
  columns: [
    { name: "id", type: "bigint", key: "primary" },
    { name: "email", type: "varchar" },
  ],
};

export const usersCodeLines: readonly string[] = [
  "// one account per email",
  "Table users {",
  "  id bigint [pk]",
  "  email varchar(255) [unique]",
  "}",
];

/** Where things stand on the board, in its own coordinates. */
export const demoBoard = {
  width: 420,
  height: 290,
  usersTable: { left: 12, top: 40, width: 158 },
  secondTable: { left: 236, top: 62, width: 172 },
};

const idColumn: DemoColumn = { name: "id", type: "bigint", key: "primary" };
const userIdColumn: DemoColumn = { name: "user_id", type: "bigint" };
const userIdForeignKey: DemoColumn = { ...userIdColumn, key: "foreign" };
const totalColumn: DemoColumn = { name: "total", type: "decimal" };
const statusColumn: DemoColumn = { name: "status", type: "varchar" };

const idLine = "  id bigint [pk]";
const userIdLine = "  user_id bigint";
const typedLines = ["  total decimal(10,2)", "  status varchar(20)"];
const relationshipLines = ["", "Ref: orders.user_id > users.id"];

const typingMs = 55;

const emptyFrame: DemoFrame = {
  durationMs: 700,
  direction: null,
  canvasTable: null,
  hasCanvasRelationship: false,
  pointer: { left: 330, top: 240 },
  changedColumns: [],
  codeLines: [],
  changedLines: [],
  caretLine: null,
};

/** Builds the frames in order, each one from the frame before it. */
function buildDemoFrames(): DemoFrame[] {
  const frames: DemoFrame[] = [emptyFrame];
  const addFrame = (durationMs: number, changes: Partial<DemoFrame>) => {
    frames.push({ ...frames.at(-1)!, durationMs, ...changes });
  };

  // On the canvas: a new table, its name, a column and a relationship. The code follows each.
  addFrame(700, { pointer: { left: 262, top: 76 } });
  addFrame(350, {
    direction: "canvas-to-code",
    canvasTable: { name: "table_1", columns: [idColumn] },
    changedColumns: ["id"],
  });
  addFrame(1100, {
    codeLines: ["", "Table table_1 {", idLine, "}"],
    changedLines: [1, 2, 3],
  });
  addFrame(350, { canvasTable: { name: "orders", columns: [idColumn] }, changedColumns: [] });
  addFrame(1000, { codeLines: ["", "Table orders {", idLine, "}"], changedLines: [1] });
  addFrame(350, {
    pointer: { left: 290, top: 142 },
    canvasTable: { name: "orders", columns: [idColumn, userIdColumn] },
    changedColumns: ["user_id"],
  });
  addFrame(1100, {
    codeLines: ["", "Table orders {", idLine, userIdLine, "}"],
    changedLines: [3],
  });
  addFrame(700, { pointer: { left: 168, top: 90 }, changedColumns: [], changedLines: [] });
  addFrame(650, { pointer: { left: 236, top: 140 } });
  addFrame(350, {
    canvasTable: { name: "orders", columns: [idColumn, userIdForeignKey] },
    hasCanvasRelationship: true,
    changedColumns: ["user_id"],
  });
  addFrame(1700, {
    codeLines: ["", "Table orders {", idLine, userIdLine, "}", ...relationshipLines],
    changedLines: [6],
  });

  // In the code: two more columns, typed. The canvas follows once the typing stops.
  const codeWhileTyping = (newLines: readonly string[]) => [
    "",
    "Table orders {",
    idLine,
    userIdLine,
    ...newLines,
    "}",
    ...relationshipLines,
  ];
  addFrame(600, {
    direction: "code-to-canvas",
    pointer: null,
    changedColumns: [],
    codeLines: codeWhileTyping(["  "]),
    changedLines: [4],
    caretLine: 4,
  });
  for (const [lineIndex, typedLine] of typedLines.entries()) {
    const finishedLines = typedLines.slice(0, lineIndex);
    const changedLines = [...finishedLines, typedLine].map((_, index) => 4 + index);
    for (let length = 3; length <= typedLine.length; length += 1) {
      addFrame(typingMs, {
        codeLines: codeWhileTyping([...finishedLines, typedLine.slice(0, length)]),
        changedLines,
        caretLine: 4 + lineIndex,
      });
    }
  }
  addFrame(500, {});
  addFrame(1800, {
    canvasTable: {
      name: "orders",
      columns: [idColumn, userIdForeignKey, totalColumn, statusColumn],
    },
    changedColumns: ["total", "status"],
  });
  addFrame(3500, { direction: null, changedColumns: [], changedLines: [], caretLine: null });
  return frames;
}

export const demoFrames: readonly DemoFrame[] = buildDemoFrames();

/** The finished diagram: what the page shows before the demo plays, and without JavaScript. */
export const finishedDemoFrame: DemoFrame = demoFrames.at(-1)!;
