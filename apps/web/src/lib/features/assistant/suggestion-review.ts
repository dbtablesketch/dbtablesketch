// What an answer suggests, tried on the open diagram and seen in the editor's review of changes (AI-07.1
// to AI-07.3), and the same for the change of a finding, which its card lists and applies (AI-04.4).
// Everything here is asked of the core; nothing is taken from the assistant's words.
import type { Operation } from "@dbtablesketch/core-protocol";
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { ChangeEffects } from "#lib/features/change-review/change-effects.ts";
import type {
  ChangeReviewState,
  ChangesToReview,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import { namesIn } from "#lib/features/change-review/object-names.ts";
import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import { nextTask } from "#lib/state/next-task.ts";

import type { AppliedChanges } from "./applied-suggestions.ts";
import type { AnswerChanges, AssistantChatPorts } from "./assistant-chat-state.svelte.ts";
import type { ChangedKind, SuggestionCounts } from "./assistant-chat.ts";
import { isChangeThere } from "./change-is-there.ts";

export type SuggestionReviewPorts = {
  changeReview: () => Pick<
    ChangeReviewState,
    "show" | "tryChanges" | "checkChanges" | "applyListed"
  >;
  /** The open diagram as a file, with the editor's own changes. */
  readDiagram: () => Promise<ArrayBuffer>;
};

type SuggestionPorts = Pick<
  AssistantChatPorts,
  "readNames" | "reviewChanges" | "checkFinding" | "runChanges" | "applyListed" | "showChanges"
>;

export function createSuggestionReview({
  changeReview,
  readDiagram,
}: SuggestionReviewPorts): SuggestionPorts {
  /** The last counts of a suggestion, which are the same while the core's answer is. */
  const lastCounts = new WeakMap<
    readonly Operation[],
    { answerKey: string; counts: SuggestionCounts }
  >();

  return {
    readNames: async () => {
      const file = await readDiagram();
      return (operations) => Object.fromEntries(namesIn(file, textsIn(operations)));
    },
    reviewChanges: async (changes) => {
      const tried = await changeReview().tryChanges(changesToReview(changes));
      if ("problem" in tried) {
        return tried;
      }
      const { answer } = tried.reviewed;
      const operations = changes.needsIds ? answer.ops : changes.operations;
      const answerKey = `${answer.digest} ${answer.layout_changes.length}`;
      const last = lastCounts.get(operations);
      const counts =
        last?.answerKey === answerKey ? last.counts : await suggestionCounts(tried.reviewed);
      lastCounts.set(operations, { answerKey, counts });
      return { operations, counts, effects: await suggestionEffects(tried.reviewed) };
    },
    checkFinding: async (changes, isListed) => {
      const toReview = changesToReview(changes);
      const { operations } = toReview;
      const checkOperations = (remaining: Operation[]) =>
        changeReview().checkChanges({ ...toReview, operations: remaining });
      const checked = await checkOperations(operations);
      if (await isChangeThere(operations, checked, checkOperations)) {
        return { state: "done" };
      }
      if ("problem" in checked) {
        return { state: "unfit", problem: checked.problem };
      }
      if (!isListed) {
        return { state: "open", listed: null };
      }
      const tried = await changeReview().tryChanges(toReview);
      if ("problem" in tried) {
        return { state: "unfit", problem: tried.problem };
      }
      const { reviewed } = tried;
      const { reviewedChanges } = await import("#lib/features/change-review/reviewed-changes.ts");
      return { state: "open", listed: { reviewed, changes: await reviewedChanges(reviewed) } };
    },
    runChanges: async (changes) => {
      const checked = await changeReview().checkChanges(changesToReview(changes));
      return "problem" in checked
        ? { problem: checked.problem, operationIndex: checked.failed?.index ?? null }
        : null;
    },
    applyListed: ({ reviewed }) =>
      changeReview().applyListed(reviewed, assistantMessages.undoLabel),
    showChanges: async (changes, signal) => {
      let applied: { reviewed: ReviewedPatch; undoStep: number | null } | null = null;
      const outcome = await changeReview().show({
        ...changesToReview(changes),
        title: assistantMessages.reviewTitle,
        undoLabel: assistantMessages.undoLabel,
        isShownWithoutFit: true,
        signal,
        onApplied: (reviewed, undoStep) => (applied = { reviewed, undoStep }),
      });
      if (outcome.outcome === "refused") {
        toast.error(outcome.reason);
      }
      return applied === null ? null : appliedChanges(applied);
    },
  };
}

async function appliedChanges(applied: {
  reviewed: ReviewedPatch;
  undoStep: number | null;
}): Promise<AppliedChanges> {
  return { counts: await suggestionCounts(applied.reviewed), undoStep: applied.undoStep };
}

function changesToReview({ operations, needsIds, names }: AnswerChanges): ChangesToReview {
  return {
    operations: withoutPlaces(operations),
    hasOwnIds: !needsIds,
    nameOf: (id) => (Object.hasOwn(names, id) ? names[id]! : null),
  };
}

/**
 * The operations without the places of what they add. Those were found on the diagram as it was when
 * the answer ended, and something else may be there by now, so each review finds them again (AI-08.1).
 */
export function withoutPlaces(operations: readonly Operation[]): Operation[] {
  const addedIds = new Set(
    operations.flatMap((operation): (string | undefined)[] => {
      switch (operation.op) {
        case "table.add":
          return [operation.table.id];
        case "note.add":
          return [operation.note.id];
        case "table.duplicate":
          return [operation.new_id];
        default:
          return [];
      }
    }),
  );
  return operations.flatMap((operation): Operation[] => {
    if (operation.op !== "layout.move") {
      return [operation];
    }
    const moves = operation.moves.filter(({ id }) => !addedIds.has(id));
    return moves.length === 0 ? [] : [{ ...operation, moves }];
  });
}

const kindOrder: readonly ChangedKind[] = [
  "schema",
  "table",
  "column",
  "index",
  "check",
  "relationship",
  "enum",
  "group",
  "note",
];

/** The changes by kind, each counted once as the review's bar and list count it. */
export async function suggestionCounts(reviewed: ReviewedPatch): Promise<SuggestionCounts> {
  // Loaded with the first suggestion, since the review needs it too.
  const { compareReviewedPatch } = await import("#lib/features/change-review/reviewed-changes.ts");
  const comparison = await compareReviewedPatch(reviewed);
  const { schemas, layout_changes: layoutChanges } = reviewed.answer;
  const marks = ["added", "changed", "removed"] as const;
  const changes = marks.flatMap((mark) =>
    kindOrder.map((kind) => ({
      kind,
      mark,
      count:
        kind === "schema"
          ? schemas[mark].length
          : comparison.changes.filter(
              (change) => change.mark === mark && change.object.kind === kind,
            ).length,
    })),
  );
  return {
    changes: changes.filter(({ count }) => count > 0),
    layoutChangeCount: layoutChanges.length,
  };
}

/**
 * What the suggestion takes away, and the issues that come and go. Worked out each time, since a name or
 * an issue can be another one while the changes, and so the core's digest, are the same.
 */
async function suggestionEffects({ base, answer }: ReviewedPatch): Promise<ChangeEffects> {
  const [{ readOwnDocument }, { effectsOf }] = await Promise.all([
    import("#lib/features/change-review/reviewed-changes.ts"),
    import("#lib/features/change-review/change-effects.ts"),
  ]);
  await nextTask();
  return effectsOf(readOwnDocument(base), answer);
}

/** Every text in the operations, the ids of objects among them. */
function textsIn(operations: readonly Operation[]): Set<string> {
  const texts = new Set<string>();
  const waiting: unknown[] = [operations];
  while (waiting.length > 0) {
    const value = waiting.pop();
    if (typeof value === "string") {
      texts.add(value);
    } else if (typeof value === "object" && value !== null) {
      for (const part of Object.values(value)) {
        waiting.push(part);
      }
    }
  }
  return texts;
}
