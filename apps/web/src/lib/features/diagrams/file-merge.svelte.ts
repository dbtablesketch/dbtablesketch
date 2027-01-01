// The merge of what changed elsewhere (PG-19), in the linked file or in another tab, for one save: it
// reviews the changes, asks about the ones that contradict, and takes them into the open document as one
// undo step for each place. It writes nothing: the storage controller reads and writes the file and the
// browser's copy, and loads this when one of them changed.
import type { Diagram, MergeConflict as ReviewedConflict } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { nextTask } from "#lib/state/next-task.ts";

import { describeConflicts } from "./merge-conflict-words.ts";
import {
  chosenSide,
  type MergeAnswer,
  type MergeChoices,
  type MergeConflict,
  type MergedChanges,
  type MergeRefusal,
  type MergeSide,
  type MergeSource,
} from "./merge-view.ts";

/** The dialog's question (PG-19.3), with what is chosen so far. */
export class MergeQuestion {
  readonly source: MergeSource;
  /** How many changes made there go in without a question. */
  readonly mergedCount: number;
  readonly conflicts: readonly MergeConflict[];
  /** Both sides changed the code, and what only the other one's says is left out (PG-19.9). */
  readonly isOtherTextLeftOut: boolean;
  choices = $state.raw<MergeChoices>({});
  /** Resolves once, with the first answer. */
  readonly answered: Promise<MergeAnswer>;
  #answer!: (answer: MergeAnswer) => void;

  constructor(
    asked: Pick<
      MergeQuestion,
      "source" | "mergedCount" | "conflicts" | "isOtherTextLeftOut" | "choices"
    >,
  ) {
    this.source = asked.source;
    this.mergedCount = asked.mergedCount;
    this.conflicts = asked.conflicts;
    this.isOtherTextLeftOut = asked.isOtherTextLeftOut;
    this.choices = asked.choices;
    this.answered = new Promise((resolve) => {
      this.#answer = resolve;
    });
  }

  choose(conflictKey: string, side: MergeSide): void {
    this.choices = { ...this.choices, [conflictKey]: side };
  }

  chooseAll(side: MergeSide): void {
    this.choices = Object.fromEntries(this.conflicts.map(({ key }) => [key, side]));
  }

  answer(answer: MergeAnswer): void {
    this.#answer(answer);
  }
}

/** What became of the changes: `merged` is in the open document, and with the others that is as it was. */
export type FileMergeOutcome =
  | { outcome: "merged" }
  | { outcome: Exclude<MergeAnswer, "merge"> }
  /** Without a reason when it is known from before that they cannot be merged, as on a locked diagram. */
  | { outcome: "refused"; refusal: MergeRefusal | null };

type FileMergeOptions = {
  session: CoreSession;
  /** Shows the question, and takes it away with null. */
  onQuestion: (question: MergeQuestion | null) => void;
};

export class FileMerge {
  readonly #options: FileMergeOptions;
  /** The open diagram before the first merge of this save. */
  #before: ArrayBuffer | null = null;
  #stepCount = 0;
  #sourceNames: readonly string[] = [];
  #isOtherTextLeftOut = false;
  /** What the one review counted; null once a choice or another merge made it something else. */
  #reviewedCount: number | null = null;
  /** About as many, for when the core cannot count them. */
  #expectedCount = 0;

  constructor(options: FileMergeOptions) {
    this.#options = options;
  }

  /**
   * Merges what changed from `base` to `other` into the open document. Called again for the other place,
   * and when one changed once more, with what was merged as the base, so nobody is asked about the same
   * twice.
   * Throws what the core or the table cap refuses for any other reason; the document then stays.
   */
  async start(
    source: MergeSource,
    base: ArrayBuffer,
    other: ArrayBuffer,
  ): Promise<FileMergeOutcome> {
    const { session } = this.#options;
    await session.whenEditsSettle();
    if (session.isDiagramLocked || !session.can("merge.apply")) {
      return { outcome: "refused", refusal: null };
    }
    try {
      return await this.#merge(source, base, other);
    } catch (error) {
      if (error instanceof CoreRequestError && error.code === "merge_refused") {
        return { outcome: "refused", refusal: refusalOf(error) };
      }
      throw error;
    }
  }

  async #merge(
    source: MergeSource,
    base: ArrayBuffer,
    other: ArrayBuffer,
  ): Promise<FileMergeOutcome> {
    const { session } = this.#options;
    let keptChoices: MergeChoices = {};
    for (;;) {
      const mine = await session.serialize({ markSaved: false });
      const { revision } = session;
      const review = await session.reviewMerge(base, other);
      if (
        review.conflicts.length === 0 &&
        review.merged === 0 &&
        ((await isSameBesidesMeta(mine, other)) || (await isSameBesidesMeta(base, other)))
      ) {
        // Nothing is new there, so there is no step to undo either.
        return { outcome: "merged" };
      }
      if (review.conflicts.length > 0) {
        const question = new MergeQuestion({
          source,
          mergedCount: review.merged,
          conflicts: await describeConflicts(review.conflicts, { base, mine, other }),
          isOtherTextLeftOut: review.other_text_changed,
          choices: keptChoices,
        });
        const answer = await this.#ask(question);
        if (answer !== "merge") {
          return { outcome: answer };
        }
        keptChoices = question.choices;
        await session.whenEditsSettle();
        if (session.revision !== revision) {
          // The document changed behind the question, so what was asked may be something else now.
          continue;
        }
      }
      const choices = Object.fromEntries(
        review.conflicts.map(({ key }) => [key, chosenSide(keptChoices, key)]),
      );
      await session.applyMerge(
        messages.fileChanged.mergeStep(source.name),
        { base, other, choices },
        () => countAddedTables({ base, mine, other }, review.conflicts, choices),
      );
      const takenCount = Object.values(choices).filter((side) => side === "other").length;
      const isMineAlone = takenCount === 0;
      this.#expectedCount += review.merged + takenCount;
      this.#reviewedCount = this.#stepCount === 0 && isMineAlone ? review.merged : null;
      this.#before ??= mine;
      this.#stepCount += 1;
      this.#isOtherTextLeftOut ||= review.other_text_changed;
      if (!this.#sourceNames.includes(source.name)) {
        this.#sourceNames = [...this.#sourceNames, source.name];
      }
      return { outcome: "merged" };
    }
  }

  async #ask(question: MergeQuestion): Promise<MergeAnswer> {
    this.#options.onQuestion(question);
    try {
      return await question.answered;
    } finally {
      this.#options.onQuestion(null);
    }
  }

  /**
   * What all merges of this save brought in, for the message; null when nothing did. `after` is the
   * open document with them. The number is the one that compare shows (D7): what a merge from `after`
   * back to the document of before would change, which the core counts.
   */
  async mergedChanges(after: ArrayBuffer): Promise<MergedChanges | null> {
    const before = this.#before;
    if (before === null) {
      return null;
    }
    const { session } = this.#options;
    const count =
      this.#reviewedCount ??
      (await session.reviewMerge(after, before).then(
        ({ merged }) => merged,
        () => this.#expectedCount,
      ));
    const isNothingNew = count === 0 && (await isSameBesidesMeta(before, after));
    if (isNothingNew && !this.#isOtherTextLeftOut) {
      return null;
    }
    return {
      sourceNames: this.#sourceNames,
      count: isNothingNew ? null : count,
      isOtherTextLeftOut: this.#isOtherTextLeftOut,
      stepCount: this.#stepCount,
      before,
    };
  }
}

function refusalOf({ details }: CoreRequestError): MergeRefusal {
  if (details.reason === "code_has_errors") {
    return details.side === "other" ? "other_code_has_errors" : "my_code_has_errors";
  }
  return details.reason as MergeRefusal;
}

/** How many tables come in that are not in my document, for the playground's table cap. */
function countAddedTables(
  files: Record<"base" | MergeSide, ArrayBuffer>,
  conflicts: readonly ReviewedConflict[],
  choices: MergeChoices,
): number {
  const tableIdsOf = (bytes: ArrayBuffer) =>
    new Set(documentOf(bytes).schema.tables.map(({ id }) => id));
  const [baseIds, mineIds] = [tableIdsOf(files.base), tableIdsOf(files.mine)];
  // One deleted here comes back only with a choice.
  const takenBackIds = new Set(
    conflicts.flatMap(({ key, id, also }) =>
      choices[key] === "other" ? [id, ...also.map((change) => change.id)] : [],
    ),
  );
  return [...tableIdsOf(files.other)].filter(
    (tableId) => !mineIds.has(tableId) && (!baseIds.has(tableId) || takenBackIds.has(tableId)),
  ).length;
}

/** Each document in a task of its own, since a large one takes a good part of a frame (PG-19.9). */
async function isSameBesidesMeta(first: ArrayBuffer, second: ArrayBuffer): Promise<boolean> {
  const textOf = async (bytes: ArrayBuffer) => {
    await nextTask();
    return JSON.stringify({ ...documentOf(bytes), meta: null });
  };
  return (await textOf(first)) === (await textOf(second));
}

const documentOf = (bytes: ArrayBuffer): Diagram => JSON.parse(new TextDecoder().decode(bytes));
