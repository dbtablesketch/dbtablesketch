// Whether an invitation goes out by mail too (TM-09), as the three places that invite answer it.

/** What came of the mail when the invitation was made or sent again. */
export type MadeEmailStatus = "queued" | "not_sent";

/** How the mail of a pending invitation stands; null for one made before there was a status. */
export type PendingEmailStatus = MadeEmailStatus | "sent" | null;

/** Anything but `queued` means that no mail goes out, so the link has to be given by hand. */
export function madeEmailStatusOf(value: unknown): MadeEmailStatus {
  return value === "queued" ? value : "not_sent";
}

/** Anything unknown reads as no status. */
export function pendingEmailStatusOf(value: unknown): PendingEmailStatus {
  return value === "queued" || value === "sent" || value === "not_sent" ? value : null;
}
