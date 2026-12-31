// What the messages about an undo say of a step beside its label, by the number the history has for it: of
// an applied proposal, the version from before it and that it can be reopened (PR-04.4).

/** A button beside the opposite action. */
export type StepOffer = { label: string; run: () => void };

export type StepNote = {
  /** The name of the version with the diagram from before the step. */
  versionBefore: string;
  /** Offered once the step was undone. */
  offerAfterUndo: StepOffer;
};

export class StepNotes {
  readonly #documentNumber: () => number;
  readonly #notes = new Map<number, StepNote & { documentNumber: number }>();

  /** `documentNumber` is another one for each opened document, whose history begins anew. */
  constructor(documentNumber: () => number) {
    this.#documentNumber = documentNumber;
  }

  add(step: number, note: StepNote): void {
    this.#notes.set(step, { ...note, documentNumber: this.#documentNumber() });
  }

  of(step: number | null): StepNote | undefined {
    const note = step === null ? undefined : this.#notes.get(step);
    return note?.documentNumber === this.#documentNumber() ? note : undefined;
  }
}
