// What changes take away (AI-05.2) and the issues that come and go with them (AI-05.3), with their names.
// The core's list of what is removed has the columns and the relationships of a removed table too, which
// no operation names. A renamed object is changed and not removed, so it is no loss. Pure.
import type { Diagram } from "@dbtablesketch/core-protocol";

import {
  createChangeWords,
  type ChangeWords,
} from "#lib/features/version-history/compare/change-words.ts";
import { changeReviewMessages } from "#lib/i18n/change-review-messages.ts";

import { namesAtOnce } from "./names-at-once.ts";
import type { PatchReview } from "./reviewed-changes.ts";

/** In the order they are named. */
const lostKinds = ["table", "column", "relationship", "enum"] as const;
export type LostKind = (typeof lostKinds)[number];

/** The first texts of a list, and how many it has. */
export type FirstTexts = { count: number; texts: readonly string[] };

export type Loss = FirstTexts & { kind: LostKind };

export type ChangeEffects = {
  losses: readonly Loss[];
  newIssues: FirstTexts;
  solvedIssues: FirstTexts;
};

type LostObject = PatchReview["removed"][number];

/** What is removed, by kind, with the first names of each; the words are those of the diagram as it is. */
export function lossesOf(
  removed: readonly LostObject[],
  words: Pick<ChangeWords, "sideText">,
  namesAtMost: number,
): Loss[] {
  const nameOf = (object: LostObject): string => {
    const name = words.sideText(object, "base")?.name || object.name || "";
    if (object.kind !== "column" || object.table_id === undefined) {
      return name;
    }
    const table = words.sideText({ kind: "table", id: object.table_id }, "base");
    return table === null ? name : `${table.name}.${name}`;
  };
  return lostKinds.flatMap((kind) => {
    const objects = removed.filter((object) => object.kind === kind);
    return objects.length === 0
      ? []
      : [{ kind, count: objects.length, texts: objects.slice(0, namesAtMost).map(nameOf) }];
  });
}

/** What a message says of changes beside their counts, on the diagram as it is. */
export function effectsOf(base: Diagram, answer: PatchReview): ChangeEffects {
  return {
    losses: lossesOf(answer.removed, createChangeWords({ base, other: base }), namesAtOnce),
    newIssues: firstIssues(answer.new_issues),
    solvedIssues: firstIssues(answer.solved_issues),
  };
}

function firstIssues({ errors, warnings }: PatchReview["new_issues"]): FirstTexts {
  const { error, warning } = changeReviewMessages;
  return {
    count: errors.length + warnings.length,
    texts: [
      ...errors.slice(0, namesAtOnce).map(({ message }) => `${error}: ${message}`),
      ...warnings.slice(0, namesAtOnce).map(({ message }) => `${warning}: ${message}`),
    ].slice(0, namesAtOnce),
  };
}
