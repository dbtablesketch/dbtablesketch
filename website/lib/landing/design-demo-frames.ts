// The frames of the landing page's design demo ("Draw the diagram, or write it in DBML"): a table drawn on the
// canvas turns up in the code, then columns typed in the code turn up on the canvas. The table is
// then deleted on the canvas, which leaves the board as it was before the drawing, so the loop goes
// on without a jump. Plain data, so the component only shows a frame and waits for its time.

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
  /** Whether the second table and its relationship fade out, just before they are gone. */
  isCanvasLeaving: boolean;
  pointer: { left: number; top: number };
  /** False while the code is being typed; the pointer keeps its place and fades. */
  isPointerVisible: boolean;
  /** Whether the Delete key shows at the pointer. */
  isDeletePressed: boolean;
  /** The columns the canvas marks as just changed. */
  changedColumns: readonly string[];
  /** The code after the users table, line by line. */
  codeLines: readonly string[];
  /** The lines of `codeLines` marked as just changed, by index. */
  changedLines: readonly number[];
  /** Whether `codeLines` fade out, just before they are gone. */
  isCodeLeaving: boolean;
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

/** The code after the users table, with the given lines after the first two columns. */
const ordersCode = (newLines: readonly string[]) => [
  "",
  "Table orders {",
  idLine,
  userIdLine,
  ...newLines,
  "}",
  ...relationshipLines,
];

/**
 * The finished diagram: what the page shows before the demo plays, and without JavaScript. The
 * loop starts from it and ends with it.
 */
export const finishedDemoFrame: DemoFrame = {
  durationMs: 3000,
  direction: null,
  canvasTable: {
    name: "orders",
    columns: [idColumn, userIdForeignKey, totalColumn, statusColumn],
  },
  hasCanvasRelationship: true,
  isCanvasLeaving: false,
  pointer: { left: 236, top: 140 },
  isPointerVisible: false,
  isDeletePressed: false,
  changedColumns: [],
  codeLines: ordersCode(typedLines),
  changedLines: [],
  isCodeLeaving: false,
  caretLine: null,
};

/** Builds the frames in order, each one from the frame before it, the first from the finished one. */
function buildDemoFrames(): DemoFrame[] {
  const frames: DemoFrame[] = [];
  const addFrame = (durationMs: number, changes: Partial<DemoFrame>) => {
    frames.push({ ...(frames.at(-1) ?? finishedDemoFrame), durationMs, ...changes });
  };

  // On the canvas: the table is deleted, and its relationship and its code go with it.
  addFrame(450, { isPointerVisible: true });
  addFrame(800, { pointer: { left: 318, top: 78 } });
  addFrame(450, { isDeletePressed: true });
  addFrame(400, { direction: "canvas-to-code", isCanvasLeaving: true });
  addFrame(500, {
    canvasTable: null,
    hasCanvasRelationship: false,
    isCanvasLeaving: false,
    isDeletePressed: false,
    changedLines: finishedDemoFrame.codeLines.map((_, index) => index).slice(1),
  });
  addFrame(400, { isCodeLeaving: true });
  addFrame(500, { direction: null, codeLines: [], changedLines: [], isCodeLeaving: false });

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
  addFrame(600, {
    direction: "code-to-canvas",
    isPointerVisible: false,
    changedColumns: [],
    codeLines: ordersCode(["  "]),
    changedLines: [4],
    caretLine: 4,
  });
  for (const [lineIndex, typedLine] of typedLines.entries()) {
    const finishedLines = typedLines.slice(0, lineIndex);
    const changedLines = [...finishedLines, typedLine].map((_, index) => 4 + index);
    for (let length = 3; length <= typedLine.length; length += 1) {
      addFrame(typingMs, {
        codeLines: ordersCode([...finishedLines, typedLine.slice(0, length)]),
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
  addFrame(finishedDemoFrame.durationMs, {
    direction: null,
    changedColumns: [],
    changedLines: [],
    caretLine: null,
  });
  return frames;
}

export const demoFrames: readonly DemoFrame[] = buildDemoFrames();
