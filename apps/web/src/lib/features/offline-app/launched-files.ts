// Files the system hands to the installed app (PG-18.7), as a double click on one does: each opens as
// a linked file, as File > Open does it (PG-09.5). The manifest asks for one window for each file, so
// several in one window come only from a browser that does not know that wish.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { OpenFilePlace } from "#lib/features/diagrams/open-file-command.ts";
import { messages } from "#lib/i18n/en.ts";
import { launchedFilesMessages } from "#lib/i18n/launched-files-messages.ts";
import { openedFileFromHandle, type OpenedFile } from "#lib/storage/file-storage.ts";

/** The browser's queue (Chromium only, so not in TypeScript's DOM types). */
export type LaunchQueue = {
  setConsumer: (consumer: (launch: { files?: readonly FileSystemHandle[] }) => void) => void;
};

export type LaunchedFilesOptions = {
  launchQueue: LaunchQueue;
  /** Called first when there are files, before any of them is read. */
  onLaunched: () => void;
  openFile: (
    file: OpenedFile,
    options: { where: OpenFilePlace; onWindowBlocked: () => void },
  ) => Promise<void>;
};

/** Opens what the queue has kept until now, and what comes while the page lives. */
export function openLaunchedFiles(options: LaunchedFilesOptions): void {
  options.launchQueue.setConsumer(({ files = [] }) => {
    const fileHandles = files.filter(
      (handle): handle is FileSystemFileHandle => handle.kind === "file",
    );
    if (fileHandles.length > 0) {
      options.onLaunched();
      void openEach(fileHandles, options.openFile);
    }
  });
}

/** The first file opens in this window, every other one in a window of its own. */
async function openEach(
  fileHandles: readonly FileSystemFileHandle[],
  openFile: LaunchedFilesOptions["openFile"],
): Promise<void> {
  const blockedFileNames: string[] = [];
  for (const [index, fileHandle] of fileHandles.entries()) {
    try {
      await openFile(
        { ...(await openedFileFromHandle(fileHandle)), isLaunched: true },
        {
          where: index === 0 ? "here" : "new_window",
          onWindowBlocked: () => blockedFileNames.push(fileHandle.name),
        },
      );
    } catch (error) {
      // Gone, or the browser may not read it: what Open file says then.
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
    }
  }
  if (blockedFileNames.length > 0) {
    toast.warning(launchedFilesMessages.notOpened(blockedFileNames.length), {
      description: launchedFilesMessages.notOpenedHint(blockedFileNames),
    });
  }
}
