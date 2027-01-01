// What another tab saved of the open diagram in this browser (PG-19.6), or renamed in the list: found before a tab writes its
// own version, and merged as a linked file is (file-merge.svelte.ts).
import { isSameStamp, type FileLink, type FileLinks } from "#lib/storage/file-links.ts";
import type { BrowserCopyBase } from "#lib/storage/recovery-drafts.ts";
import type { StorageAdapter } from "#lib/storage/storage-adapter.ts";

/** The diagram as another tab saved it, and the file it was linked to then. */
export type NewerBrowserCopy = { copy: BrowserCopyBase; link: FileLink | null };

/**
 * The browser's copy when it was saved or renamed since the `known` one. Null when it is, when the diagram is
 * not saved here, and when storage cannot be read: the save that follows says what is wrong.
 */
export async function findNewerBrowserCopy(
  { storage, fileLinks }: { storage: StorageAdapter; fileLinks: FileLinks },
  diagramId: string,
  known: Pick<BrowserCopyBase, "savedAt" | "renamedAt">,
): Promise<NewerBrowserCopy | null> {
  try {
    const summaries = await storage.list();
    const summary = summaries.find(({ id }) => id === diagramId);
    if (!summary) {
      return null;
    }
    const { savedAt, renamedAt } = summary;
    if (savedAt === known.savedAt && renamedAt === known.renamedAt) {
      return null;
    }
    // Before the copy: a save in between then makes the link older than the copy, never newer.
    const link = await fileLinks.read(diagramId).catch(() => null);
    return { copy: { savedAt, renamedAt, bytes: await storage.load(diagramId) }, link };
  } catch {
    return null;
  }
}

/**
 * What the other tab last met in the linked file, when that is later than what this tab did: its copy
 * has it, so once the copy is merged only what came into the file afterwards is new.
 */
export async function laterMeetingWithFile(
  fileLinks: FileLinks,
  link: FileLink,
  linkOfOtherTab: FileLink | null,
): Promise<{ link: FileLink; base: ArrayBuffer } | null> {
  const stamp = linkOfOtherTab?.stamp;
  if (!linkOfOtherTab || !stamp || (link.stamp && isSameStamp(link.stamp, stamp))) {
    return null;
  }
  if (link.stamp && link.stamp.lastModified > stamp.lastModified) {
    return null;
  }
  try {
    const isSameFile = await link.fileHandle.isSameEntry(linkOfOtherTab.fileHandle);
    const base = isSameFile ? await fileLinks.readBase(linkOfOtherTab) : null;
    return base && { link: { ...link, stamp }, base };
  } catch {
    return null;
  }
}

/** Whether a file was only touched, or written again as it was. */
export function haveSameBytes(first: ArrayBuffer, second: ArrayBuffer): boolean {
  if (first.byteLength !== second.byteLength) {
    return false;
  }
  const [firstBytes, secondBytes] = [new Uint8Array(first), new Uint8Array(second)];
  for (let position = 0; position < firstBytes.length; position += 1) {
    if (firstBytes[position] !== secondBytes[position]) {
      return false;
    }
  }
  return true;
}
