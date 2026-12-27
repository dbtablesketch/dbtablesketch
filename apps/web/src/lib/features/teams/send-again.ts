// Sending a pending invitation again (TM-09.4), as the states of the three lists answer it.
import type { MadeEmailStatus } from "#lib/server-api/invitation-email.ts";

/** The invitation with its new link, which no later answer holds. */
export type SentAgainInvitation = { email: string; link: string; emailStatus: MadeEmailStatus };

/** What came of it; null when the person has left the page or may not invite any more. */
export type SendAgainResult =
  { kind: "made"; invitation: SentAgainInvitation } | { kind: "refused"; problem: string } | null;
