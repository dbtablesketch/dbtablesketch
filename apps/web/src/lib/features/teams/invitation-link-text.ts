// What stands above the link of an invitation just made or sent again (TM-09.1): whether a mail takes
// it there or the person has to.
import { messages } from "#lib/i18n/en.ts";
import { invitationMailMessages } from "#lib/i18n/invitation-mail-messages.ts";
import type { MadeEmailStatus } from "#lib/server-api/invitation-email.ts";

/** With email off nothing is said about it (TM-09.2). */
export function describeInvitationLink(
  { email, emailStatus }: { email: string; emailStatus: MadeEmailStatus },
  isEmailOn: boolean,
): string {
  if (emailStatus === "queued") {
    return invitationMailMessages.isBeingSent(email);
  }
  return isEmailOn
    ? invitationMailMessages.notSent(email)
    : messages.teamSettings.linkDescription(email);
}
