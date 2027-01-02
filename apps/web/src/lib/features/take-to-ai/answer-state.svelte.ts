// A chat's answer in the dialog of Take to your AI (AI-10.4 to AI-10.6): the pasted text, and what
// came of looking for changes in it. The changes go to the review, which alone applies them; until
// then nothing of the diagram is touched.
import type { Operation } from "@dbtablesketch/core-protocol";

import { answerMessages as labels } from "#lib/i18n/take-to-ai-messages.ts";

import { isForAnotherDiagram } from "./answer-ids.ts";
import { isTooLarge, readAnswer, tooLargeAnswer, type ReadAnswer } from "./read-answer.ts";
import type { AnswerPorts } from "./take-to-ai-source.ts";

/** Why there is no review to look at. */
export type AnswerFinding = Exclude<ReadAnswer, { kind: "changes" }>;

export class AnswerState {
  #text = $state("");
  finding = $state.raw<AnswerFinding | null>(null);
  /** From Show changes until the review is refused, closed or applied. */
  isShowing = $state(false);
  readonly #ports: () => AnswerPorts | null;

  constructor(ports: () => AnswerPorts | null) {
    this.#ports = ports;
  }

  get text(): string {
    return this.#text;
  }

  /**
   * What was found was about the text before. A text over the limit is refused here, and the field
   * keeps what it had: Chromium stands still for minutes over 10 MB in a text field.
   */
  set text(text: string) {
    if (isTooLarge(text)) {
      this.finding = tooLargeAnswer;
      return;
    }
    this.#text = text;
    this.finding = null;
  }

  showChanges = async (): Promise<void> => {
    const ports = this.#ports();
    const { text } = this;
    if (ports === null || this.isShowing || text.trim() === "") {
      return;
    }
    // Emptied first, so the same words are said again.
    this.finding = null;
    this.isShowing = true;
    let finding: AnswerFinding | null;
    try {
      const answer = readAnswer(text);
      finding = answer.kind === "changes" ? await this.#review(ports, answer.operations) : answer;
    } catch (error) {
      finding = { kind: "refused", reason: error instanceof Error ? error.message : String(error) };
    } finally {
      this.isShowing = false;
    }
    if (text === this.text) {
      this.finding = finding;
    }
  };

  async #review(ports: AnswerPorts, operations: Operation[]): Promise<AnswerFinding | null> {
    const outcome = await ports.review({
      title: labels.reviewTitle,
      operations,
      undoLabel: labels.undoLabel,
    });
    if (outcome.outcome === "applied") {
      this.text = "";
      return null;
    }
    if (outcome.outcome === "closed") {
      return null;
    }
    const isOfAnother =
      outcome.operationIndex !== null && isForAnotherDiagram(operations, await ports.readDiagram());
    return { kind: "refused", reason: isOfAnother ? labels.anotherDiagram : outcome.reason };
  }
}
