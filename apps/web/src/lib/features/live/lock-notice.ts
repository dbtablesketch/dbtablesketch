// Says that somebody else locked or unlocked the open diagram (DM-12.5).
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";

export function showLockNotice(person: string, isLocked: boolean): void {
  const { locked, unlocked } = liveMessages.lock;
  // One at a time: only the last of them is still true.
  toast(isLocked ? locked(person) : unlocked(person), { id: "diagram-lock" });
}
