// The message that a new version of the app is ready (PG-18.4). It takes no focus and stays until it
// is answered. Shared with the design preview (`?show=new-version`).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { newVersionMessages } from "#lib/i18n/new-version-messages.ts";

/** Shows it, and returns what takes it away again. `onClose` runs when the person closes it. */
export function showNewVersionMessage({
  onReload,
  onClose,
}: {
  onReload: () => void;
  onClose?: () => void;
}): () => void {
  const messageId = "new-version";
  let isTakenAway = false;
  toast(newVersionMessages.ready, {
    id: messageId,
    duration: Infinity,
    closeButton: true,
    action: { label: newVersionMessages.reload, onClick: onReload },
    onDismiss: () => {
      if (!isTakenAway) {
        onClose?.();
      }
    },
  });
  return () => {
    isTakenAway = true;
    toast.dismiss(messageId);
  };
}

export function showNotReloaded(): void {
  toast.error(newVersionMessages.notKept, { description: newVersionMessages.notKeptHint });
}
