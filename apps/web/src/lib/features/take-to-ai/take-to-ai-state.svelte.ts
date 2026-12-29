// The text of Take to your AI (AI-10.2): the question, how to answer, and the schema of the scope,
// which the core writes. While the dialog is open it follows the diagram, which others may change.
import type { Scope } from "@dbtablesketch/core-protocol";
import { answerText } from "@dbtablesketch/core-protocol/link-prompts";

import type { TakeToAiSource } from "./take-to-ai-source.ts";

/** How long a change of the diagram waits before the schema is read again. */
export const rereadMilliseconds = 1000;
/** What a token is taken to be (AI-10.1). */
const charactersPerToken = 4;

export class TakeToAiState {
  question = $state("");
  /** Why there is no schema, in the core's words. */
  problem = $state<string | null>(null);
  #schemaText = $state.raw<string | null>(null);
  readonly #source: () => TakeToAiSource;
  #scope: Scope | null = null;
  /** Counts what was asked for, so the answer for an earlier scope is passed over. */
  #visit = 0;
  #isReading = false;
  #isOutdated = false;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(source: () => TakeToAiSource) {
    this.#source = source;
  }

  /**
   * The text that is shown and copied, in two parts, so that typing a question leaves the long one
   * alone; null until the core has written the schema.
   */
  readonly textParts = $derived.by<[beforeSchema: string, schema: string] | null>(() => {
    const schemaText = this.#schemaText;
    if (schemaText === null) {
      return null;
    }
    const { dialect } = this.#source();
    // The schema stands at the end of the text.
    return [answerText({ question: this.question, dialect, schemaText: "" }), schemaText];
  });
  readonly tokenCount = $derived(
    this.textParts === null
      ? null
      : Math.ceil((this.textParts[0].length + this.textParts[1].length) / charactersPerToken),
  );

  /** Reads the schema of a scope, in place of the one before. */
  show(scope: Scope): void {
    this.stop();
    this.#scope = scope;
    this.#schemaText = null;
    this.problem = null;
    void this.#read();
  }

  /** The diagram has changed: its schema is read again, at most once a second. */
  noteChange(): void {
    if (this.#scope === null || this.#timer !== undefined) {
      return;
    }
    if (this.#isReading) {
      this.#isOutdated = true;
      return;
    }
    this.#timer = setTimeout(() => {
      this.#timer = undefined;
      void this.#read();
    }, rereadMilliseconds);
  }

  /** The dialog is closed: nothing is read any more. */
  stop(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#scope = null;
    this.#visit += 1;
    this.#isReading = false;
    this.#isOutdated = false;
  }

  async #read(): Promise<void> {
    const scope = this.#scope;
    if (scope === null) {
      return;
    }
    const visit = this.#visit;
    this.#isReading = true;
    let schemaText: string | null = null;
    let problem: string | null = null;
    try {
      schemaText = await this.#source().readSchema(scope);
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error);
    }
    if (visit !== this.#visit) {
      return;
    }
    this.#schemaText = schemaText;
    this.problem = problem;
    this.#isReading = false;
    if (this.#isOutdated) {
      this.#isOutdated = false;
      this.noteChange();
    }
  }
}
