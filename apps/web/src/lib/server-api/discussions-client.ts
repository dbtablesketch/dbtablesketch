// The discussions of one diagram (DS-01 to DS-06, DS-09.2): the thirteen requests of
// crates/dbtablesketch-server/src/features/discussions/routes.rs. Every answer is checked field by
// field, so what the panel gets has the shape its types say. Every failure is an `AuthRequestError`
// (server-api-request.ts).
import { photoOf } from "#lib/server-api/person-photo.ts";
import {
  bodyOf,
  listIn,
  numberIn,
  optionalTextIn,
  readAnswer,
  textIn,
  WrongShapeError,
  yesOrNoIn,
  type Body,
} from "#lib/server-api/answer-fields.ts";
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** What a thread is about: an object of the diagram by its id, or the whole diagram. */
export type DiscussionAnchor = DiscussedObjectId | { kind: "diagram" };

/** One object of the diagram, by its kind and its id. */
export type DiscussedObjectId = { kind: "table" | "group" | "note"; id: string };

export type DiscussionStatus = "open" | "resolved";

/** A thread without a pin or with one (D36). It is one or the other from its start. */
export type ThreadKind = "discussion" | "canvas_thread";

/** Somebody who wrote, started or resolved; null in their place when the account was deleted. */
export type DiscussionParticipant = {
  id: string;
  name: string;
  /** Where the person's photo is (AC-07); null or left out without one. */
  photoAddress?: string | null;
};

export type DiscussionMessage = {
  id: string;
  /** Its place in the thread. Numbers of deleted messages are missing. */
  number: number;
  author: DiscussionParticipant | null;
  /** As typed, with `@{id}` for each mention; null for a deleted first message. */
  text: string | null;
  /** The people whose ids stand in the text, by the names they have now (DS-09.1). */
  mentions: DiscussionParticipant[];
  /** RFC 3339 text, as every time here. */
  createdAt: string;
  /** When the text was last changed, null for never. */
  editedAt: string | null;
};

/** A thread without its messages. */
export type DiscussionThread = {
  id: string;
  anchor: DiscussionAnchor;
  status: DiscussionStatus;
  startedBy: DiscussionParticipant | null;
  startedAt: string;
  /** Null while it is open, and when the account was deleted. */
  resolvedBy: DiscussionParticipant | null;
  /** Null while it is open. */
  resolvedAt: string | null;
  lastAnchorName: LastAnchorName;
};

/**
 * The name an object had when it was deleted, to be read only while the diagram lacks it. Null when it
 * was never deleted, and when the server did not learn it.
 */
export type LastAnchorName = string | null;

export type StartedThread = { thread: DiscussionThread; messages: DiscussionMessage[] };

export type ThreadPage = StartedThread & {
  /** What the messages before these are read with, null when there are none. */
  nextCursor: string | null;
};

/** A thread in the list. */
export type ListedThread = {
  id: string;
  anchor: DiscussionAnchor;
  /** The first 300 characters of the first message as typed, null when that one was deleted. */
  firstMessageBeginning: string | null;
  /** The people that beginning mentions. */
  firstMessageMentions: DiscussionParticipant[];
  answerCount: number;
  newestMessage: { author: DiscussionParticipant | null; createdAt: string };
  /** Whether somebody else wrote in it what the person has not seen. */
  isUnread: boolean;
  lastAnchorName: LastAnchorName;
};

export type ThreadListPage = {
  /** The one with the newest message first, 50 at most. */
  threads: ListedThread[];
  /** What the next page is read with, null on the last one. */
  nextCursor: string | null;
  /** How much has happened in the diagram's discussions, from before the threads were read. */
  discussionCount: number;
};

/** A place on the canvas, or from the top left corner of a table or a group, in diagram units. */
export type PinPlace = { x: number; y: number };

/** A canvas thread (D36), with what its pin shows. */
export type PinnedThread = {
  id: string;
  /** What the pin is connected to, or the whole diagram for a free one. */
  anchor: DiscussionAnchor;
  lastAnchorName: LastAnchorName;
  pin: PinPlace;
  /** Where the pin was when its object was deleted, to be read only while the diagram lacks it. */
  lastSpot: PinPlace | null;
  status: DiscussionStatus;
  startedBy: DiscussionParticipant | null;
  answerCount: number;
  isUnread: boolean;
};

export type AnchorNumbers = { anchor: DiscussionAnchor; openCount: number; unreadCount: number };

export type DiscussionSummary = {
  /** Every anchor with an open discussion. */
  anchors: AnchorNumbers[];
  /** All unread discussions, resolved ones too. */
  unreadCount: number;
  /** Every canvas thread, which the numbers of the discussions leave out (DS-12.6). */
  canvasThreads: PinnedThread[];
  unreadCanvasThreadCount: number;
  discussionCount: number;
};

/** What a new thread is made of. Both ids are UUID v7: sent again, they make nothing new. */
export type NewThread = {
  threadId: string;
  messageId: string;
  anchor: DiscussionAnchor;
  /** Where its pin is, for a canvas thread alone. */
  pin?: PinPlace;
  text: string;
};

export type NewMessage = { messageId: string; text: string };

/**
 * The requests about one diagram's discussions, which the panel's state is given. A text that newly
 * mentions somebody who is not among `readPeople` is refused with 422 `mention_not_allowed`.
 */
export interface DiscussionRequests {
  /** 422 `anchor_not_found` for an object that the stored diagram does not have, 409 `id_taken`. */
  startThread(newThread: NewThread): Promise<StartedThread>;
  /** Opens a resolved thread again; 409 `id_taken`. */
  addMessage(threadId: string, newMessage: NewMessage): Promise<DiscussionMessage>;
  /** 403 `forbidden` for everybody but the author, 404 `not_found` for a deleted message. */
  changeMessage(threadId: string, messageId: string, text: string): Promise<DiscussionMessage>;
  /** Takes the thread along when no other message has a text. */
  deleteMessage(threadId: string, messageId: string): Promise<void>;
  deleteThread(threadId: string): Promise<void>;
  /** With an object only the threads about it. */
  listThreads(
    status: DiscussionStatus,
    cursor: string | null,
    object: DiscussedObjectId | null,
  ): Promise<ThreadListPage>;
  readSummary(): Promise<DiscussionSummary>;
  /** Everybody the person may mention, in no order (DS-09.2). It needs comment. */
  readPeople(): Promise<DiscussionParticipant[]>;
  /** With the count of the list or the summary that the person has seen. */
  markAllRead(discussionCount: number): Promise<void>;
  /** The newest 100 messages, or the 100 before the cursor, in their order. */
  readThread(threadId: string, cursor: string | null): Promise<ThreadPage>;
  markThreadRead(threadId: string, messageId: string): Promise<void>;
  setThreadStatus(threadId: string, status: DiscussionStatus): Promise<DiscussionThread>;
  /** With where its pin is from then on, for a canvas thread alone (DS-13.3). */
  attachThread(
    threadId: string,
    anchor: DiscussionAnchor,
    pin?: PinPlace,
  ): Promise<DiscussionThread>;
}

/**
 * The requests to the server, on a `fetch` that tests can replace. The list and Mark all as read are for
 * the threads of one kind (DS-12.6).
 */
export class DiscussionsClient implements DiscussionRequests {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;
  readonly #discussionsPath: string;
  readonly #kind: ThreadKind;

  constructor(
    diagramId: string,
    messages: AuthClientMessages,
    fetchFunction?: typeof fetch,
    kind: ThreadKind = "discussion",
  ) {
    this.#kind = kind;
    this.#discussionsPath = `/api/diagrams/${encodeURIComponent(diagramId)}/discussions`;
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  async startThread(newThread: NewThread): Promise<StartedThread> {
    const answer = await this.#requester.send<unknown>("POST", this.#discussionsPath, {
      thread_id: newThread.threadId,
      message_id: newThread.messageId,
      anchor: newThread.anchor,
      // A discussion is sent without the field.
      pin: newThread.pin,
      text: newThread.text,
    });
    return this.#read(answer, startedThreadOf);
  }

  async addMessage(threadId: string, newMessage: NewMessage): Promise<DiscussionMessage> {
    const answer = await this.#requester.send<unknown>(
      "POST",
      `${this.#threadPath(threadId)}/messages`,
      { message_id: newMessage.messageId, text: newMessage.text },
    );
    return this.#read(answer, messageOf);
  }

  async changeMessage(
    threadId: string,
    messageId: string,
    text: string,
  ): Promise<DiscussionMessage> {
    const path = this.#messagePath(threadId, messageId);
    return this.#read(await this.#requester.send<unknown>("PUT", path, { text }), messageOf);
  }

  async deleteMessage(threadId: string, messageId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", this.#messagePath(threadId, messageId));
  }

  async deleteThread(threadId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("DELETE", this.#threadPath(threadId));
  }

  async listThreads(
    status: DiscussionStatus,
    cursor: string | null,
    object: DiscussedObjectId | null,
  ): Promise<ThreadListPage> {
    const search = new URLSearchParams({ status });
    if (this.#kind === "canvas_thread") {
      search.set("kind", this.#kind);
    }
    if (object !== null) {
      search.set("anchor_kind", object.kind);
      search.set("anchor_id", object.id);
    }
    if (cursor !== null) {
      search.set("cursor", cursor);
    }
    const path = `${this.#discussionsPath}?${search}`;
    return this.#read(await this.#requester.send<unknown>("GET", path), threadListPageOf);
  }

  async readSummary(): Promise<DiscussionSummary> {
    const path = `${this.#discussionsPath}/summary`;
    return this.#read(await this.#requester.send<unknown>("GET", path), summaryOf);
  }

  async readPeople(): Promise<DiscussionParticipant[]> {
    const people = await this.#requester.send<unknown>("GET", `${this.#discussionsPath}/people`);
    return this.#read({ people }, (body) => listIn(body, "people", participantOf));
  }

  async markAllRead(discussionCount: number): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", `${this.#discussionsPath}/read`, {
      discussion_count: discussionCount,
      ...(this.#kind === "canvas_thread" && { kind: this.#kind }),
    });
  }

  async readThread(threadId: string, cursor: string | null): Promise<ThreadPage> {
    const search = cursor === null ? "" : `?${new URLSearchParams({ cursor })}`;
    const path = `${this.#threadPath(threadId)}${search}`;
    return this.#read(await this.#requester.send<unknown>("GET", path), threadPageOf);
  }

  async markThreadRead(threadId: string, messageId: string): Promise<void> {
    await this.#requester.sendWithoutAnswer("PUT", `${this.#threadPath(threadId)}/read`, {
      message_id: messageId,
    });
  }

  async setThreadStatus(threadId: string, status: DiscussionStatus): Promise<DiscussionThread> {
    const path = `${this.#threadPath(threadId)}/status`;
    return this.#read(await this.#requester.send<unknown>("PUT", path, { status }), threadOf);
  }

  async attachThread(
    threadId: string,
    anchor: DiscussionAnchor,
    pin?: PinPlace,
  ): Promise<DiscussionThread> {
    const path = `${this.#threadPath(threadId)}/anchor`;
    // A discussion is sent without the field.
    return this.#read(await this.#requester.send<unknown>("PUT", path, { anchor, pin }), threadOf);
  }

  #threadPath(threadId: string): string {
    return `${this.#discussionsPath}/${encodeURIComponent(threadId)}`;
  }

  #messagePath(threadId: string, messageId: string): string {
    return `${this.#threadPath(threadId)}/messages/${encodeURIComponent(messageId)}`;
  }

  #read<Answer>(answer: unknown, answerOf: (body: Body) => Answer): Answer {
    return readAnswer(answer, answerOf, this.#messages);
  }
}

const participantOf = (body: Body): DiscussionParticipant => ({
  id: textIn(body, "id"),
  name: textIn(body, "name"),
  ...photoOf(body.avatar_id === undefined ? null : optionalTextIn(body, "avatar_id")),
});

const participantIn = (body: Body, field: string): DiscussionParticipant | null =>
  body[field] === null ? null : participantOf(bodyOf(body[field]));

function anchorIn(body: Body): DiscussionAnchor {
  const anchor = bodyOf(body.anchor);
  const kind = textIn(anchor, "kind");
  switch (kind) {
    case "diagram":
      return { kind };
    case "table":
    case "group":
    case "note":
      return { kind, id: textIn(anchor, "id") };
    default:
      throw new WrongShapeError("kind");
  }
}

function statusIn(body: Body): DiscussionStatus {
  const status = textIn(body, "status");
  if (status !== "open" && status !== "resolved") {
    throw new WrongShapeError("status");
  }
  return status;
}

/** A message in the panel's words, from an answer or from the live connection. */
export const messageOf = (body: Body): DiscussionMessage => ({
  id: textIn(body, "id"),
  number: numberIn(body, "number"),
  author: participantIn(body, "author"),
  text: optionalTextIn(body, "text"),
  mentions: listIn(body, "mentions", participantOf),
  createdAt: textIn(body, "created_at"),
  editedAt: optionalTextIn(body, "edited_at"),
});

/** A thread without its messages, from where a message is. */
export const threadOf = (body: Body): DiscussionThread => ({
  id: textIn(body, "id"),
  anchor: anchorIn(body),
  status: statusIn(body),
  startedBy: participantIn(body, "started_by"),
  startedAt: textIn(body, "started_at"),
  resolvedBy: participantIn(body, "resolved_by"),
  resolvedAt: optionalTextIn(body, "resolved_at"),
  lastAnchorName: optionalTextIn(body, "last_anchor_name"),
});

const startedThreadOf = (body: Body): StartedThread => ({
  thread: threadOf(body),
  messages: listIn(body, "messages", messageOf),
});

const threadPageOf = (body: Body): ThreadPage => ({
  ...startedThreadOf(body),
  nextCursor: optionalTextIn(body, "next_cursor"),
});

function listedThreadOf(body: Body): ListedThread {
  const newestMessage = bodyOf(body.newest_message);
  return {
    id: textIn(body, "id"),
    anchor: anchorIn(body),
    firstMessageBeginning: optionalTextIn(body, "first_message_beginning"),
    firstMessageMentions: listIn(body, "first_message_mentions", participantOf),
    answerCount: numberIn(body, "answer_count"),
    newestMessage: {
      author: participantIn(newestMessage, "author"),
      createdAt: textIn(newestMessage, "created_at"),
    },
    isUnread: yesOrNoIn(body, "is_unread"),
    lastAnchorName: optionalTextIn(body, "last_anchor_name"),
  };
}

const threadListPageOf = (body: Body): ThreadListPage => ({
  threads: listIn(body, "threads", listedThreadOf),
  nextCursor: optionalTextIn(body, "next_cursor"),
  discussionCount: numberIn(body, "discussion_count"),
});

const anchorNumbersOf = (body: Body): AnchorNumbers => ({
  anchor: anchorIn(body),
  openCount: numberIn(body, "open_count"),
  unreadCount: numberIn(body, "unread_count"),
});

const pinPlaceIn = (body: Body, field: string): PinPlace => {
  const place = bodyOf(body[field]);
  return { x: numberIn(place, "x"), y: numberIn(place, "y") };
};

const pinnedThreadOf = (body: Body): PinnedThread => ({
  id: textIn(body, "id"),
  anchor: anchorIn(body),
  lastAnchorName: optionalTextIn(body, "last_anchor_name"),
  pin: pinPlaceIn(body, "pin"),
  lastSpot: body.last_spot === null ? null : pinPlaceIn(body, "last_spot"),
  status: statusIn(body),
  startedBy: participantIn(body, "started_by"),
  answerCount: numberIn(body, "answer_count"),
  isUnread: yesOrNoIn(body, "is_unread"),
});

const summaryOf = (body: Body): DiscussionSummary => ({
  anchors: listIn(body, "anchors", anchorNumbersOf),
  unreadCount: numberIn(body, "unread_count"),
  canvasThreads: listIn(body, "canvas_threads", pinnedThreadOf),
  unreadCanvasThreadCount: numberIn(body, "unread_canvas_thread_count"),
  discussionCount: numberIn(body, "discussion_count"),
});
