// The shape of a tool that the open page offers an agent in the person's browser (MC-08, decision
// D35): a plain function with a name, a text, a JSON Schema for its input and an answer in text.
// What a browser calls these things is known to browser-tools.ts alone.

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

/** The page that offers tools, with what its tools need to know. */
export type AgentPage =
  | { name: "start" | "tools" }
  | {
      name: "diagram";
      /** Whether the diagram is open and on the screen; it is asked again whenever it changes. */
      isShown: () => boolean;
    };
