// Why something chosen on a dashboard card did not work, in words: access that changed while the list
// was open says so (TM-03.6), anything else is a storage problem like in the editor.
import { describeStorageProblem } from "#lib/features/diagrams/save-places.ts";
import { peopleMessages } from "#lib/i18n/people-messages.ts";
import { isLevelTooLow, storageProblemOf } from "#lib/storage/storage-adapter.ts";

export function describeCardProblem(error: unknown): string {
  if (isLevelTooLow(error)) {
    return peopleMessages.cardProblems.lowered;
  }
  const problem = storageProblemOf(error);
  return problem === "not_found"
    ? peopleMessages.cardProblems.gone
    : describeStorageProblem(problem, true);
}
