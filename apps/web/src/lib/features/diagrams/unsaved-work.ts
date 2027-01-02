// Work that was never saved (PG-08.11), read from the recovery drafts for the start page. Loaded with
// the first such draft, since reading a document is of no other use there (PF-03.1).
import { describeDiagramFile } from "#lib/storage/diagram-summary.ts";
import type { RecoveryDrafts } from "#lib/storage/recovery-drafts.ts";
import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

export type UnsavedWork = Pick<DiagramSummary, "id" | "name" | "dialect" | "tableCount"> & {
  /** When it was changed last, as ISO 8601. */
  changedAt: string;
};

/** The drafts with a change in them, the one changed last first; one that cannot be read is left out. */
export async function readUnsavedWork(
  drafts: Pick<RecoveryDrafts, "read">,
  draftIds: readonly string[],
): Promise<UnsavedWork[]> {
  const unsavedWork: UnsavedWork[] = [];
  for (const draftId of draftIds) {
    try {
      const draft = await drafts.read(draftId);
      if (draft === null || draft.isUnchanged) {
        continue;
      }
      const { name, dialect, tableCount } = describeDiagramFile(draft.bytes);
      unsavedWork.push({ id: draftId, name, dialect, tableCount, changedAt: draft.writtenAt });
    } catch {
      // The others are still listed, and this one stays at its own address.
    }
  }
  return unsavedWork.sort((first, second) => second.changedAt.localeCompare(first.changedAt));
}
