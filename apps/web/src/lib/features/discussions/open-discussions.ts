// What the Discussions tab of the editor needs, in one import: the panel with the Markdown parser,
// its requests and its state, and who is signed in (DS-10.6).
import { newObjectId } from "#lib/core";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { AuthClient } from "#lib/server-api/auth-client.ts";
import { DiscussionsClient } from "#lib/server-api/discussions-client.ts";

import { copyDiscussionLink } from "./copy-discussion-link.ts";
import DiscussionsPanel from "./discussions-panel.svelte";
import { DiscussionsState } from "./discussions-state.svelte.ts";
import { tellOfAttaching } from "./tell-of-attaching.ts";
import { tellingOfChanges } from "./telling-of-changes.ts";

export type OpenedDiscussions = {
  DiscussionsPanel: typeof DiscussionsPanel;
  discussions: DiscussionsState;
  /** The line over the canvas while an object is chosen (DS-05.3), loaded when that begins. */
  loadChoosingLine: () => Promise<typeof import("./choosing-line.svelte")>;
  /** Whose messages can be changed. */
  userId: string;
  /** The name that the pin of a new canvas thread has the initials of. */
  userName: string;
  copyLink: (threadId: string) => Promise<void>;
};

/**
 * `diagramPath` is the path of the diagram's page, and `onChange` is called after each own write and
 * read mark.
 */
export async function openDiscussions(
  diagramId: string,
  diagramPath: string,
  whenDiagramStored: () => Promise<void>,
  onChange: () => void,
): Promise<OpenedDiscussions> {
  const user = await new AuthClient(messages.accountPages).currentUser();
  if (user === null) {
    throw new Error("Nobody is signed in.");
  }
  const requests = new DiscussionsClient(diagramId, discussionMessages.requests);
  return {
    DiscussionsPanel,
    discussions: new DiscussionsState({
      requests: tellingOfChanges(requests, onChange),
      makeId: newObjectId,
      unexpectedAnswer: discussionMessages.requests.unexpectedAnswer,
      whenDiagramStored,
      tellOfAttaching,
    }),
    loadChoosingLine: () => import("./choosing-line.svelte"),
    userId: user.id,
    userName: user.name,
    copyLink: (threadId) => copyDiscussionLink(new URL(diagramPath, location.origin), threadId),
  };
}
