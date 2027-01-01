// The notice that the linked file changed on disk (PG-17.4, PG-09.7): autosave left the file alone,
// or the diagram opened from the list shows this browser's copy. One notice at a time, shared by
// the editor and its design preview, and so is the message after a merge (PG-19.2).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

/** What found the changed file, and the file's path as the top bar shows it. */
export type FileChangedNotice = {
  foundBy: "autosave" | "opening";
  fileName: string;
  /** Save can merge the file; the save status says that it changed then too (PG-19.7). */
  canMerge?: true;
};

const noticeId = "linked-file-changed";
/** Long enough to read it and decide. */
const noticeMilliseconds = 20_000;

/**
 * `onDecide` runs when the notice's button is clicked, which says Merge with `offersMerge`. Without it
 * the button opens the file's version, or after an autosave asks which one to keep.
 */
export function showFileChangedNotice(
  notice: FileChangedNotice,
  onDecide: () => void,
  { offersMerge = false } = {},
): void {
  const labels = messages.fileChanged;
  const isFromAutosave = notice.foundBy === "autosave";
  toast.warning(labels.noticeTitle(notice.fileName), {
    id: noticeId,
    description: isFromAutosave ? labels.autosaveLeftIt : labels.openedBrowserCopy,
    duration: noticeMilliseconds,
    action: {
      label: offersMerge ? labels.merge : isFromAutosave ? labels.decide : labels.openFileVersion,
      onClick: onDecide,
    },
  });
}

/** Takes the notice away: the question was answered, or the editor closed. */
export function dismissFileChangedNotice(): void {
  toast.dismiss(noticeId);
}

const mergedNoticeId = "linked-file-merged";
const mergedNoticeMilliseconds = 10_000;

/**
 * Says how many changes of the file came in, with View (what they are) and Undo, and that comments of its
 * code did not (PG-19.9). Without a count that is all there is to say.
 */
export function showMergedNotice(
  merged: { count: number | null; fileName: string; isOtherTextLeftOut?: boolean },
  { onView, onUndo }: { onView: () => void; onUndo: () => void },
): void {
  const labels = messages.fileChanged;
  const viewButton = { label: labels.viewMerged, onClick: onView };
  const leftOut = labels.otherTextLeftOut(merged.fileName);
  const look = {
    id: mergedNoticeId,
    duration: mergedNoticeMilliseconds,
    classes: { title: "wrap-anywhere", description: "wrap-anywhere" },
  };
  if (merged.count === null) {
    // A message with the same id keeps what the last one had and this one does not name.
    toast(leftOut, { ...look, description: undefined, cancel: undefined, action: undefined });
    return;
  }
  toast(labels.merged(merged.count, merged.fileName), {
    ...look,
    description: merged.isOtherTextLeftOut ? leftOut : undefined,
    // Compare shows nothing of what it does not count.
    cancel: merged.count > 0 ? viewButton : undefined,
    action: { label: messages.undoFeedback.undo, onClick: onUndo },
  });
}

/** Takes the message away once another step follows the merge, which Undo would take back instead. */
export function dismissMergedNotice(): void {
  toast.dismiss(mergedNoticeId);
}
