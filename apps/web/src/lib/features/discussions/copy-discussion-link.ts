// Copy link in a discussion (DS-02.5).
import { copyText } from "#lib/features/sharing/copy-text.ts";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";

import { discussionAddress } from "./discussion-address.ts";

export async function copyDiscussionLink(diagramAddress: URL, threadId: string): Promise<void> {
  await copyText(discussionAddress(diagramAddress, threadId).href, discussionMessages.linkCopy);
}
