// `suggest_changes` (MC-08.3, MC-08.4): an agent shows what it would change in the open diagram. The
// review over the editor (change-review/) is where the person applies it or not; this only hands the
// changes over and answers as soon as they are on the screen, since a person may look for minutes.
import type { Operation } from "@dbtablesketch/core-protocol";
import proposalLimits from "@dbtablesketch/core-protocol/proposal-limits.json";

import type {
  ChangeReviewState,
  ReviewOutcome,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";
import { readLinkChanges } from "#lib/features/diagram-links/link-changes.ts";
import { agentToolMessages } from "#lib/i18n/agent-tool-messages.ts";
import { changeReviewMessages } from "#lib/i18n/change-review-messages.ts";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import { AgentToolError, type AgentTool } from "./agent-tool.ts";
import { toolGone } from "./open-schema.ts";
import { schemaTextOf } from "./schema-input.ts";

const messages = agentToolMessages.suggestChanges;
const longestTitle = proposalLimits.longest_title;

/** The part of the editor's review that a tool may use: there is no way to apply in it. */
export type ReviewForAgent = Pick<ChangeReviewState, "show" | "isOpen" | "reviewed" | "close">;

type Suggestion = { title: string; operations: Operation[] };

export function suggestChangesTool(review: ReviewForAgent): AgentTool {
  return {
    name: "suggest_changes",
    description: messages.description,
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          minLength: 1,
          maxLength: longestTitle,
          description: messages.fields.title,
        },
        patch: { type: "object", description: messages.fields.patch },
      },
      required: ["title", "patch"],
      additionalProperties: false,
    },
    isReadOnly: false,
    // Why a change does not run is said with the names of the diagram's objects.
    answersWhatPeopleTyped: true,
    run: async (input, signal) => {
      const suggestion = readSuggestion(input);
      if (review.isOpen) {
        throw new AgentToolError("review_open", messages.reviewOpen);
      }
      return answerOf(await showSuggestion(review, suggestion, signal));
    },
  };
}

/** Resolves once the review is on the screen, or throws why it is not. */
async function showSuggestion(
  review: ReviewForAgent,
  { title, operations }: Suggestion,
  signal: AbortSignal,
): Promise<ReviewedPatch> {
  const shown = Promise.withResolvers<ReviewedPatch>();
  const outcome = review.show({
    title,
    operations,
    undoLabel: messages.undoLabel,
    onShown: () => {
      // The person may have lost the right to edit, or the agent given up, while the core worked.
      if (signal.aborted || review.reviewed === null) {
        review.close();
        return;
      }
      shown.resolve(review.reviewed);
    },
  });
  const first = await Promise.race([shown.promise, outcome]);
  if ("answer" in first) {
    return first;
  }
  throw notShown(first, operations);
}

function notShown(outcome: ReviewOutcome, operations: readonly Operation[]): AgentToolError {
  if (outcome.outcome !== "refused") {
    return toolGone();
  }
  const { reason, operationIndex } = outcome;
  const operation = operationIndex === null ? undefined : operations[operationIndex];
  return operationIndex === null || operation === undefined
    ? new AgentToolError("not_shown", messages.notShown(reason))
    : new AgentToolError(
        "does_not_run",
        messages.doesNotRun(reason, operationIndex + 1, operation.op),
      );
}

async function answerOf(reviewed: ReviewedPatch): Promise<string> {
  // The review has loaded this file already, and counts the changes with it.
  const { reviewedChanges } = await import("#lib/features/change-review/reviewed-changes.ts");
  const { counts, layoutChangeCount, isEmpty } = await reviewedChanges(reviewed);
  if (isEmpty) {
    return messages.shownWithoutChanges;
  }
  const words = editorMessages.versionHistory.compare.counts;
  const objectCounts = [
    words.added(counts.added),
    words.changed(counts.changed),
    words.removed(counts.removed),
  ].join(", ");
  return messages.shown(
    layoutChangeCount === 0
      ? objectCounts
      : `${objectCounts} ${changeReviewMessages.layoutChangeCount(layoutChangeCount)}`,
  );
}

const wrongInput = (message: string) => new AgentToolError("wrong_input", message);

/**
 * Throws an AgentToolError that names what is wrong. Which operations a proposal may hold (AL-03.2)
 * is checked by the core's review, which refuses the others by their place.
 */
function readSuggestion(input: Record<string, unknown>): Suggestion {
  const unknownField = Object.keys(input).find(
    (field) => field !== "title" && field !== "patch" && (input[field] ?? null) !== null,
  );
  if (unknownField !== undefined) {
    throw wrongInput(messages.unknownField(unknownField));
  }
  const title = typeof input.title === "string" ? input.title.trim() : "";
  // Characters as the server counts them, so an emoji is one.
  if (title === "" || Array.from(title).length > longestTitle) {
    throw wrongInput(messages.wrongTitle(longestTitle));
  }
  const changes = readLinkChanges(
    schemaTextOf("patch", input.patch),
    diagramLinkMessages.pastedChanges,
  );
  if (!changes.ok) {
    throw wrongInput(changes.message);
  }
  return { title, operations: changes.operations };
}
