// Whether a refused change says that the person may not manage access any more (TM-07.4).
import { isLevelTooLow, type StorageError } from "#lib/storage/storage-adapter.ts";

export function isManagingOver(problem: StorageError | null): boolean {
  return problem !== null && (isLevelTooLow(problem) || problem.problem === "not_found");
}
