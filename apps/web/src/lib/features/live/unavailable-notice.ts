// The notice that there is no live connection to be had, so the diagram is saved whole (RT-07.7).
// Shared with the design preview.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { liveMessages } from "#lib/i18n/live-messages.ts";

export function showUnavailableNotice(): void {
  toast(liveMessages.unavailable, { duration: 8000, closeButton: true });
}
