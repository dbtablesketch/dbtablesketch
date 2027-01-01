// Stores a recovery draft, for the page (recovery-drafts.ts) and for the draft worker.
import { abortQuietly, storeNames, transactionDone } from "./browser-database.ts";
import type { RecoveryDraft } from "./recovery-drafts.ts";

/**
 * Writes the draft in place of the diagram's earlier one. Without room for what it was made from
 * (PG-19.1) the changes are stored alone: they matter more than a later merge.
 */
export async function putRecoveryDraft(database: IDBDatabase, draft: RecoveryDraft): Promise<void> {
  try {
    await putOnce(database, draft);
  } catch (error) {
    if (!draft.base) {
      throw error;
    }
    const draftAlone = { ...draft };
    delete draftAlone.base;
    await putOnce(database, draftAlone);
  }
}

async function putOnce(database: IDBDatabase, draft: RecoveryDraft): Promise<void> {
  const transaction = database.transaction(storeNames.recoveryDrafts, "readwrite");
  const written = transactionDone(transaction);
  // Keep the rejection handled when `put` itself throws; it is awaited at the end.
  written.catch(() => undefined);
  try {
    transaction.objectStore(storeNames.recoveryDrafts).put(draft);
  } catch (error) {
    abortQuietly(transaction);
    throw error;
  }
  await written;
}
