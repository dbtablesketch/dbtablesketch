// The others' cursors and selections in the code editor (RT-02.4): a line in the person's color with
// their name above it, and what they have selected behind the text. The name goes after 3 seconds and
// is back when the cursor moves or the mouse is on it. The marks move with the text by themselves. Only
// loaded with an editor on a page that has other people (load-presence.ts).
import { StateEffect, StateField, type Extension } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";

import { personColor, personSurfaceStyle } from "./person-colors.ts";

export type CodeCursor = {
  connectionId: string;
  name: string;
  colorNumber: number;
  from: number;
  /** Where the cursor is. */
  to: number;
};

export type CodeCursorChanges = {
  placed?: readonly CodeCursor[];
  removedIds?: readonly string[] | "all";
};

/** `moveCount` makes a new line of one that moved, whose name shows again. */
type ShownCursor = CodeCursor & { moveCount: number };
type ShownCursors = { cursors: readonly ShownCursor[]; marks: DecorationSet };

class CursorLine extends WidgetType {
  constructor(
    readonly cursor: ShownCursor,
    /** In the first line there is no room above. */
    readonly isNameBelow: boolean,
  ) {
    super();
  }

  override eq({ cursor, isNameBelow }: CursorLine): boolean {
    return (
      cursor.connectionId === this.cursor.connectionId &&
      cursor.name === this.cursor.name &&
      cursor.colorNumber === this.cursor.colorNumber &&
      cursor.moveCount === this.cursor.moveCount &&
      isNameBelow === this.isNameBelow
    );
  }

  override toDOM(): HTMLElement {
    const { connectionId, name, colorNumber } = this.cursor;
    const line = document.createElement("span");
    line.className = `code-cursor${this.isNameBelow ? " code-cursor-first-line" : ""}`;
    line.dataset.codeCursor = connectionId;
    line.ariaHidden = "true";
    line.style.borderColor = personColor(colorNumber);
    const label = document.createElement("span");
    label.className = "code-cursor-name";
    // Drawn by the style, so that it is no text of the code.
    label.dataset.name = name;
    label.style.cssText = personSurfaceStyle(colorNumber);
    line.append(label);
    return line;
  }

  // The editor puts its own cursor where somebody clicks.
  override ignoreEvent(): boolean {
    return false;
  }
}

const changeCursors = StateEffect.define<CodeCursorChanges>();

function marksOf(cursors: readonly ShownCursor[], firstLineEnd: number): DecorationSet {
  const marks = cursors.flatMap((cursor) => {
    const { from, to, colorNumber, connectionId } = cursor;
    const line = Decoration.widget({
      widget: new CursorLine(cursor, to <= firstLineEnd),
      side: -1,
    }).range(to);
    if (from === to) {
      return [line];
    }
    const selection = Decoration.mark({
      class: "code-selection",
      attributes: {
        "data-code-selection": connectionId,
        style: `--person: ${personColor(colorNumber)}`,
      },
    }).range(from, to);
    return [selection, line];
  });
  return Decoration.set(marks, true);
}

function cursorsAfter(
  cursors: readonly ShownCursor[],
  { placed = [], removedIds = [] }: CodeCursorChanges,
  textLength: number,
): ShownCursor[] {
  const shown = new Map(cursors.map((cursor) => [cursor.connectionId, cursor]));
  for (const connectionId of removedIds === "all" ? [...shown.keys()] : removedIds) {
    shown.delete(connectionId);
  }
  for (const cursor of placed) {
    const to = Math.min(cursor.to, textLength);
    const from = Math.min(cursor.from, to);
    const known = shown.get(cursor.connectionId);
    const isMoved = known?.from !== from || known.to !== to;
    const moveCount = (known?.moveCount ?? 0) + (isMoved ? 1 : 0);
    shown.set(cursor.connectionId, { ...cursor, from, to, moveCount });
  }
  return [...shown.values()];
}

const cursorsField = StateField.define<ShownCursors>({
  create: () => ({ cursors: [], marks: Decoration.none }),
  update(shown, { changes, docChanged, effects, state }) {
    let { cursors } = shown;
    if (docChanged) {
      cursors = cursors.map((cursor) => {
        const to = changes.mapPos(cursor.to, -1);
        const isEmpty = cursor.from === cursor.to;
        const from = isEmpty ? to : Math.min(to, changes.mapPos(cursor.from, 1));
        return { ...cursor, from, to };
      });
    }
    for (const effect of effects) {
      if (effect.is(changeCursors)) {
        cursors = cursorsAfter(cursors, effect.value, state.doc.length);
      }
    }
    return cursors === shown.cursors
      ? shown
      : { cursors, marks: marksOf(cursors, state.doc.line(1).to) };
  },
  provide: (field) => EditorView.decorations.from(field, ({ marks }) => marks),
});

const look = EditorView.theme({
  ".code-cursor": {
    position: "relative",
    display: "inline-block",
    height: "1.2em",
    marginLeft: "-1px",
    marginRight: "-1px",
    borderLeft: "2px solid",
    verticalAlign: "text-bottom",
  },
  // Where the mouse brings the name back.
  ".code-cursor::before": { content: '""', position: "absolute", inset: "0 -3px 0 -5px" },
  ".code-cursor-name": {
    position: "absolute",
    bottom: "100%",
    left: "-2px",
    zIndex: "5",
    maxWidth: "10rem",
    overflow: "hidden",
    padding: "0 5px",
    borderRadius: "3px",
    fontFamily: "var(--font-sans)",
    fontSize: "11px",
    fontStyle: "normal",
    fontWeight: "500",
    lineHeight: "16px",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    pointerEvents: "none",
    // It is gone at once, so nothing moves with reduced motion either.
    animation: "code-cursor-name-gone 0s 3s forwards",
  },
  ".code-cursor-name::after": { content: "attr(data-name)" },
  ".code-cursor-first-line .code-cursor-name": { top: "100%", bottom: "auto" },
  ".code-cursor:hover .code-cursor-name": { animation: "none" },
  "@keyframes code-cursor-name-gone": { to: { visibility: "hidden" } },
  ".code-selection": {
    // No stronger, so that a comment still has 4.5 to 1 on it in the dark theme; the line shows it.
    backgroundColor: "color-mix(in srgb, var(--person) 8%, transparent)",
    boxShadow: "inset 0 -2px 0 var(--person)",
  },
});

/** Who hears of an editor's updates. The editor's state outlives its page, and this does not. */
const listeners = new WeakMap<EditorView, (update: ViewUpdate) => void>();

const codeCursors: Extension = [
  cursorsField,
  look,
  EditorView.updateListener.of((update) => listeners.get(update.view)?.(update)),
];

/** Has the editor take the others' cursors, and tells of its updates until the answer is called. */
export function followCodeEditor(
  view: EditorView,
  onUpdate: (update: ViewUpdate) => void,
): () => void {
  if (view.state.field(cursorsField, false) === undefined) {
    view.dispatch({ effects: StateEffect.appendConfig.of(codeCursors) });
  }
  listeners.set(view, onUpdate);
  return () => listeners.delete(view);
}

export function changeCodeCursors(view: EditorView, changes: CodeCursorChanges): void {
  view.dispatch({ effects: changeCursors.of(changes) });
}
