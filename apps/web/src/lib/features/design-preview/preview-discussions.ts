// The design preview's discussions: a pretend server with a few threads that show every state of the
// panel. It keeps nothing after a reload.
import { newObjectId } from "#lib/core";
import {
  noteName,
  type FindObject,
  type FoundObject,
} from "#lib/features/discussions/discussion-object.ts";
import type { DiscussionReader } from "#lib/features/discussions/discussion-rights.ts";
import { DiscussionSummary } from "#lib/features/discussions/discussion-summary.svelte.ts";
import { DiscussionsState } from "#lib/features/discussions/discussions-state.svelte.ts";
import { FakeDiscussions } from "#lib/features/discussions/fake-discussions.ts";
import { tellOfAttaching } from "#lib/features/discussions/tell-of-attaching.ts";
import { tellingOfChanges } from "#lib/features/discussions/telling-of-changes.ts";
import { discussionMessages } from "#lib/i18n/discussion-messages.ts";
import type {
  DiscussionAnchor,
  DiscussionParticipant,
  DiscussionRequests,
} from "#lib/server-api/discussions-client.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewPhotoOf } from "./preview-photos.ts";

// The people of preview-people-access.ts, and one whose account is deleted.
const ada: DiscussionParticipant = {
  id: "ada",
  name: "Ada Admin",
  photoAddress: previewPhotoOf("ada"),
};
const ana: DiscussionParticipant = { id: "ana", name: "Ana Example" };
const bea: DiscussionParticipant = {
  id: "bea",
  name: "Bea Member",
  photoAddress: previewPhotoOf("bea"),
};
const cleo: DiscussionParticipant = {
  id: "cleo",
  name: "Cleo Example",
  photoAddress: previewPhotoOf("cleo"),
};
const finn: DiscussionParticipant = { id: "finn", name: "Finn Sample" };

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

const everyFormat = `The **order total** is stored *twice*: in \`orders.total\` and as the sum of the items.

> The total is what the customer agreed to pay.

What speaks for keeping both:

- a price may change after the order
- reports read one row instead of many

Before we decide:

1. count the orders where they differ
2. ask [the finance team](https://shop.example/finance)

\`\`\`
SELECT orders.id FROM orders JOIN order_items ON order_items.order_id = orders.id GROUP BY orders.id;
\`\`\`

The numbers are at https://shop.example/reports/totals`;

/** How many messages the long discussion has: more than the server gives at a time. */
const longDiscussionLength = 130;

export type PreviewDiscussions = {
  discussions: DiscussionsState;
  reader: DiscussionReader;
  /** The numbers of the badges on the canvas and of the tab (DS-03.1). */
  summary: DiscussionSummary;
  /** Cleo answers the open discussion. */
  answerAsOther: (threadId: string, text: string) => Promise<void>;
  /** Ana deletes it. */
  deleteAsOther: (threadId: string) => Promise<void>;
};

/** How many discussions the badge with the highest number has: more than it writes out. */
const mostDiscussionsOfTable = 104;

/** One for each open preview, so the panel is as it was left when its tab opens again. */
const discussionsByDiagram = new WeakMap<PreviewDiagram, Promise<PreviewDiscussions>>();

export function previewDiscussionsOf(
  diagram: PreviewDiagram,
  level: AccessLevel,
  hasBadges: boolean,
): Promise<PreviewDiscussions> {
  let discussions = discussionsByDiagram.get(diagram);
  if (discussions === undefined) {
    discussions = createPreviewDiscussions(diagram, level, hasBadges);
    discussionsByDiagram.set(diagram, discussions);
  }
  return discussions;
}

/** The panel of somebody with this level: Ada's own diagram, or one that Bea was given access to. */
async function createPreviewDiscussions(
  diagram: PreviewDiagram,
  level: AccessLevel,
  hasBadges: boolean,
): Promise<PreviewDiscussions> {
  const viewer = level === "admin" ? ada : bea;
  // Set back while the samples are written, so each has a time of its own.
  let writtenBefore = 0;
  // Only the samples may be about a table that is not there.
  let areSamplesWritten = false;
  const server = new FakeDiscussions({
    people: [ada, ana, bea, cleo, finn],
    now: () => new Date(Date.now() - writtenBefore),
    hasObject: (anchor) =>
      !areSamplesWritten ||
      anchor.kind === "diagram" ||
      nameInPreview(diagram, anchor.kind, anchor.id) !== null,
  });
  const requestsOf = (person: DiscussionParticipant) => server.requestsOf(person, "admin");
  const requests = server.requestsOf(viewer, level);

  async function start(
    person: DiscussionParticipant,
    anchor: DiscussionAnchor,
    text: string,
    before: number,
  ): Promise<{ threadId: string; messageId: string }> {
    writtenBefore = before;
    const ids = { threadId: newObjectId(), messageId: newObjectId() };
    await requestsOf(person).startThread({ ...ids, anchor, text });
    return ids;
  }

  async function answer(
    person: DiscussionParticipant,
    threadId: string,
    text: string,
    before: number,
  ): Promise<string> {
    writtenBefore = before;
    const messageId = newObjectId();
    await requestsOf(person).addMessage(threadId, { messageId, text });
    return messageId;
  }

  const resolved = await start(
    ana,
    { kind: "note", id: "note-review-key" },
    "Is this note still true?",
    20 * day,
  );
  await answer(cleo, resolved.threadId, "Yes, the key stays as it is.", 19 * day);
  writtenBefore = 18 * day;
  await requestsOf(cleo).setThreadStatus(resolved.threadId, "resolved");

  const ofDeletedAccount = await start(
    finn,
    { kind: "table", id: "removed-table" },
    "Do we need this table at all?",
    12 * day,
  );
  await answer(viewer, ofDeletedAccount.threadId, `No, it can go, @{${finn.id}}.`, 11 * day);
  server.deleteAccount(finn.id);
  server.keepLastName("removed-table", "coupons");

  const long = await start(
    ana,
    { kind: "group", id: "catalog" },
    "Notes from moving the catalog, step by step.",
    6 * day,
  );
  const writers = [cleo, ana, viewer];
  for (let step = 1; step < longDiscussionLength; step += 1) {
    const writer = writers[step % writers.length] ?? ana;
    const before = 6 * day - step * 10 * minute;
    await answer(writer, long.threadId, `Step ${step} is done.`, before);
  }

  const withDeletedMessage = await start(
    cleo,
    { kind: "table", id: "products" },
    "Something written in the wrong place.",
    3 * day,
  );
  await answer(
    viewer,
    withDeletedMessage.threadId,
    "I think this belongs to another table.",
    2 * day,
  );
  await requestsOf(cleo).deleteMessage(withDeletedMessage.threadId, withDeletedMessage.messageId);

  // One, several and very many on an object, some of them unread below (`?show=discussion-badges`).
  if (hasBadges) {
    const twoLines: DiscussionAnchor = { kind: "note", id: "note-two-lines" };
    await start(cleo, { kind: "table", id: "orders" }, "Do we keep cancelled orders?", 4 * day);
    await start(ana, { kind: "table", id: "orders" }, "Which time zone is placed_at in?", 4 * day);
    await start(ana, { kind: "note", id: "note-review-key" }, "Who decides this?", 4 * day);
    await start(cleo, twoLines, "One of the two may go.", 4 * day);
    for (let question = 1; question <= mostDiscussionsOfTable; question += 1) {
      const before = 4 * day + question * minute;
      await start(ana, { kind: "table", id: "shipments" }, `Question ${question}`, before);
    }
  }

  // What is there at the first look counts as read, and what comes after it is unread.
  await requests.readSummary();

  const ownText = "Every table needs a comment before we show this to anybody.";
  const own = await start(viewer, { kind: "diagram" }, ownText, 5 * hour);
  await requests.markThreadRead(own.threadId, own.messageId);

  const formatted = await start(ana, { kind: "table", id: "orders" }, everyFormat, 2 * hour);
  const changedId = await answer(viewer, formatted.threadId, "I will count them.", hour);
  writtenBefore = 50 * minute;
  await requestsOf(viewer).changeMessage(
    formatted.threadId,
    changedId,
    "I will count them **today**.",
  );
  // Half a minute more, since the page's clock is a little behind.
  await answer(
    cleo,
    formatted.threadId,
    `@{${viewer.id}}, finance answers by Friday. @{${ana.id}} asked them.`,
    5.5 * minute,
  );

  if (hasBadges) {
    const sales: DiscussionAnchor = { kind: "group", id: "sales" };
    await start(ana, sales, "Should payments be in this group?", 3 * hour);
    await start(cleo, sales, "Is there a table for refunds?", 3 * hour);
    await start(ana, { kind: "note", id: "note-two-lines" }, "Which one is the origin?", 3 * hour);
  }

  writtenBefore = 0;
  areSamplesWritten = true;
  const summary = new DiscussionSummary({
    readSummary: () => requests.readSummary(),
    canRead: () => true,
  });
  await summary.read();
  const discussions = new DiscussionsState({
    requests: tellingOfChanges(slowed(requests), () => void summary.read()),
    makeId: newObjectId,
    unexpectedAnswer: discussionMessages.requests.unexpectedAnswer,
    tellOfAttaching,
  });
  return {
    discussions,
    reader: { userId: viewer.id, level },
    summary,
    answerAsOther: async (threadId, text) => {
      await requestsOf(cleo).addMessage(threadId, { messageId: newObjectId(), text });
      discussions.readAgain(true);
    },
    deleteAsOther: async (threadId) => {
      await requestsOf(ana).deleteThread(threadId);
      const { discussionCount } = await requestsOf(ana).readSummary();
      const event = {
        type: "discussion",
        kind: "thread_deleted",
        discussion_count: discussionCount,
        thread_id: threadId,
        user_id: ana.id,
        user_name: ana.name,
      } as const;
      discussions.takeEvent(event, false);
    },
  };
}

/** Sending takes a moment, so that what shows meanwhile can be seen. */
function slowed(requests: DiscussionRequests): DiscussionRequests {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 400));
  return {
    ...requests,
    startThread: async (newThread) => {
      await wait();
      return requests.startThread(newThread);
    },
    addMessage: async (threadId, newMessage) => {
      await wait();
      return requests.addMessage(threadId, newMessage);
    },
    changeMessage: async (threadId, messageId, text) => {
      await wait();
      return requests.changeMessage(threadId, messageId, text);
    },
  };
}

/** The name of one of the preview's objects, as it is at the moment. */
export function nameInPreview(
  diagram: PreviewDiagram,
  ...[kind, objectId]: Parameters<FindObject>
): string | null {
  switch (kind) {
    case "table":
      return diagram.table(objectId)?.name ?? null;
    case "group":
      return diagram.groups.find(({ id }) => id === objectId)?.name ?? null;
    case "note": {
      const note = diagram.notes.find(({ id }) => id === objectId);
      return note === undefined ? null : noteName(note.text);
    }
  }
}

/** The names that the panel has shown, by the objects' ids, for those that are deleted afterwards. */
const shownNames = new WeakMap<PreviewDiagram, Map<string, string>>();

export function findInPreview(
  diagram: PreviewDiagram,
  ...[kind, objectId]: Parameters<FindObject>
): FoundObject {
  const names = shownNames.get(diagram) ?? new Map<string, string>();
  shownNames.set(diagram, names);
  const name = nameInPreview(diagram, kind, objectId);
  if (name === null) {
    return { state: "deleted", lastName: names.get(objectId) ?? null, deletedBy: null };
  }
  names.set(objectId, name);
  return { state: "there", name };
}
