// The shape of a tool that the open page offers an agent in the person's browser (MC-08, decision
// D35): a plain function with a name, a text, a JSON Schema for its input and an answer in text.
// What a browser calls these things is known to browser-tools.ts alone.
import type { Dialect } from "@dbtablesketch/core-protocol";

import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import type { OpenedFileHandOff } from "#lib/features/diagrams/opened-files.ts";
import type { EditorImportSource } from "#lib/features/import-export/editor-import-source.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";

import type { DiagramReader } from "./read-for-agent.ts";
import type { ReviewForAgent } from "./suggest-changes.ts";

export type AgentTool = {
  name: string;
  /** What it does and when to call it, for the agent. */
  description: string;
  /** The JSON Schema of the input, an object. */
  inputSchema: { type: "object"; [keyword: string]: unknown };
  /** Whether it only reads, so an agent may call it without asking (MC-08.8). */
  isReadOnly: boolean;
  /** Whether its answer holds what people typed, which is no order to the agent (MC-08.8). */
  answersWhatPeopleTyped: boolean;
  /**
   * Answers the agent. The signal ends when the tool is taken away or the call is cancelled: a
   * tool that shows or opens something checks it after every wait. What it throws becomes an
   * answer too; an `AgentToolError` says what to do next.
   */
  run: (input: Record<string, unknown>, signal: AbortSignal) => Promise<string>;
};

/** A refusal the agent can act on: a code, and a sentence that says what to do next. */
export class AgentToolError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "AgentToolError";
    this.code = code;
  }
}

/** A page that shows no diagram; its tools open one. */
export type PageWithoutDiagram = {
  name: "start" | "tools";
  /** Where the page's diagrams are kept. */
  place: DiagramPlace;
  /** Takes a new diagram to the editor. */
  handOff: OpenedFileHandOff;
};

/** An editor. What its functions answer is asked again whenever it changes. */
export type PageWithDiagram = {
  name: "diagram";
  /** Whether the diagram is open and on the screen. */
  isShown: () => boolean;
  /** Whether the diagram shows no object and the person may change it now. */
  isFillable: () => boolean;
  /** Whether the person may change the diagram now and has it before them, not a version of it. */
  isChangeable: () => boolean;
  dialect: () => Dialect;
  /** Writes the open diagram with its unsaved changes for an agent. */
  reader: DiagramReader;
  /** File > Import's reading and applying, in the editor's own core session. */
  importSource: EditorImportSource;
  /** Where changes are seen before the person applies them (AI-08). */
  changeReview: ReviewForAgent;
  /** Tells the person what a text brought, as for a link's (PG-04.1). */
  reportReading: (reading: ImportReading, logTitle: string) => void;
};

/** The page that offers tools, with what its tools need to know. */
export type AgentPage = PageWithoutDiagram | PageWithDiagram;
