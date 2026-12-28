// A pretend server for discussions, from memory: it answers as
// crates/dbtablesketch-server/src/features/discussions/ does. The design preview and the tests use it;
// each person has requests of their own on the same threads.
import type {
  AnchorNumbers,
  DiscussedObjectId,
  DiscussionAnchor,
  DiscussionMessage,
  DiscussionParticipant,
  DiscussionRequests,
  DiscussionStatus,
  DiscussionSummary,
  DiscussionThread,
  ListedThread,
  NewMessage,
  NewThread,
  StartedThread,
  ThreadListPage,
  ThreadPage,
} from "#lib/server-api/discussions-client.ts";
import { AuthRequestError, type FieldError } from "#lib/server-api/server-api-request.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

const threadsOnPage = 50;
const messagesOnPage = 100;
const longestText = 10_000;
const beginningLength = 300;

type StoredMessage = DiscussionMessage & { storedAtCount: number };

type StoredThread = {
  thread: DiscussionThread;
  /** In their order. */
  messages: StoredMessage[];
  lastNumber: number;
  /** The last number each person has read, by their id. */
  readNumbers: Map<string, number>;
};

export type FakeDiscussionsOptions = {
  /** The time of what is stored next. */
  now?: () => Date;
  /** Whether the diagram has the object, which it has without this. */
  hasObject?: (anchor: DiscussionAnchor) => boolean;
};

export class FakeDiscussions {
  readonly #threads = new Map<string, StoredThread>();
  /** The count up to which each person has read everything, by their id. */
  readonly #readBefore = new Map<string, number>();
  readonly #now: () => Date;
  readonly #hasObject: (anchor: DiscussionAnchor) => boolean;
  #discussionCount = 0;

  constructor(options: FakeDiscussionsOptions = {}) {
    this.#now = options.now ?? (() => new Date());
    this.#hasObject = options.hasObject ?? (() => true);
  }

  /** The requests of one person with this level on the diagram. */
  requestsOf(person: DiscussionParticipant, level: AccessLevel = "comment"): DiscussionRequests {
    const requireComment = () => {
      if (level === "view") {
        throw forbidden("Your access to this diagram does not allow this.");
      }
    };
    const canDeleteAnybodys = level === "edit" || level === "admin";
    // Each is `async`, so a refusal is a rejected promise as the client's is.
    return {
      startThread: async (newThread) => {
        requireComment();
        return this.#startThread(person, newThread);
      },
      addMessage: async (threadId, newMessage) => {
        requireComment();
        return this.#addMessage(person, threadId, newMessage);
      },
      changeMessage: async (threadId, messageId, text) => {
        requireComment();
        return this.#changeMessage(person, threadId, messageId, text);
      },
      deleteMessage: async (threadId, messageId) => {
        requireComment();
        this.#deleteMessage(person, canDeleteAnybodys, threadId, messageId);
      },
      deleteThread: async (threadId) => {
        requireComment();
        this.#deleteThread(person, canDeleteAnybodys, threadId);
      },
      listThreads: async (status, cursor, object) =>
        this.#listThreads(person, status, cursor, object),
      readSummary: async () => this.#readSummary(person),
      markAllRead: async (discussionCount) => {
        const readBefore = Math.min(discussionCount, this.#discussionCount);
        this.#readBefore.set(person.id, Math.max(readBefore, this.#readBeforeOf(person)));
      },
      readThread: async (threadId, cursor) => this.#readThread(threadId, cursor),
      markThreadRead: async (threadId, messageId) => {
        const stored = this.#threadWith(threadId);
        const { number } = messageIn(stored, messageId);
        const readNumber = Math.max(number, stored.readNumbers.get(person.id) ?? 0);
        stored.readNumbers.set(person.id, readNumber);
      },
      setThreadStatus: async (threadId, status) => {
        requireComment();
        return this.#setThreadStatus(person, threadId, status);
      },
      attachThread: async (threadId, anchor) => {
        requireComment();
        return this.#attachThread(threadId, anchor);
      },
    };
  }

  /** Keeps the name of an object that was deleted, as the server does with the change that does it. */
  keepLastName(objectId: string, name: string): void {
    for (const stored of this.#threads.values()) {
      const { anchor } = stored.thread;
      if (anchor.kind !== "diagram" && anchor.id === objectId) {
        stored.thread = { ...stored.thread, lastAnchorName: name };
      }
    }
  }

  /** Leaves what a person wrote and did as that of a deleted account. */
  deleteAccount(personId: string): void {
    const withoutPerson = (participant: DiscussionParticipant | null) =>
      participant?.id === personId ? null : participant;
    for (const stored of this.#threads.values()) {
      const { thread } = stored;
      stored.thread = {
        ...thread,
        startedBy: withoutPerson(thread.startedBy),
        resolvedBy: withoutPerson(thread.resolvedBy),
      };
      stored.messages = stored.messages.map((message) => ({
        ...message,
        author: withoutPerson(message.author),
      }));
    }
  }

  #startThread(person: DiscussionParticipant, newThread: NewThread): StartedThread {
    const { threadId, messageId, anchor, text } = newThread;
    checkText(text);
    const known = this.#threads.get(threadId);
    const threadOfMessage = this.#threadOfMessage(messageId);
    if (known !== undefined || threadOfMessage !== null) {
      const firstMessage = known?.messages[0];
      const isOwn =
        known === threadOfMessage &&
        known?.thread.startedBy?.id === person.id &&
        firstMessage?.id === messageId;
      if (!isOwn) {
        throw idTaken();
      }
      return { thread: known.thread, messages: [messageOf(firstMessage)] };
    }
    if (!this.#hasObject(anchor)) {
      throw anchorNotFound();
    }
    const message = this.#newMessage(person, 1, { messageId, text });
    const thread: DiscussionThread = {
      id: threadId,
      anchor,
      status: "open",
      startedBy: person,
      startedAt: message.createdAt,
      resolvedBy: null,
      resolvedAt: null,
      lastAnchorName: null,
    };
    this.#threads.set(threadId, {
      thread,
      messages: [message],
      lastNumber: 1,
      readNumbers: new Map(),
    });
    return { thread, messages: [messageOf(message)] };
  }

  #addMessage(
    person: DiscussionParticipant,
    threadId: string,
    newMessage: NewMessage,
  ): DiscussionMessage {
    checkText(newMessage.text);
    const stored = this.#threadWith(threadId);
    const threadOfMessage = this.#threadOfMessage(newMessage.messageId);
    if (threadOfMessage !== null) {
      const known = messageIn(threadOfMessage, newMessage.messageId);
      if (threadOfMessage !== stored || known.author?.id !== person.id) {
        throw idTaken();
      }
      return messageOf(known);
    }
    stored.lastNumber += 1;
    const message = this.#newMessage(person, stored.lastNumber, newMessage);
    stored.messages.push(message);
    stored.thread = { ...stored.thread, status: "open", resolvedBy: null, resolvedAt: null };
    return messageOf(message);
  }

  #changeMessage(
    person: DiscussionParticipant,
    threadId: string,
    messageId: string,
    text: string,
  ): DiscussionMessage {
    checkText(text);
    const stored = this.#threadWith(threadId);
    const message = messageWithTextIn(stored, messageId);
    if (message.author?.id !== person.id) {
      throw forbidden("Only the person who wrote a message can change it.");
    }
    if (message.text === text) {
      return messageOf(message);
    }
    const changed = { ...message, text, editedAt: this.#now().toISOString() };
    stored.messages = stored.messages.map((known) => (known === message ? changed : known));
    this.#discussionCount += 1;
    return messageOf(changed);
  }

  #deleteMessage(
    person: DiscussionParticipant,
    canDeleteAnybodys: boolean,
    threadId: string,
    messageId: string,
  ): void {
    const stored = this.#threadWith(threadId);
    const message = messageWithTextIn(stored, messageId);
    if (message.author?.id !== person.id && !canDeleteAnybodys) {
      throw forbidden("Your access to this diagram does not allow this.");
    }
    if (stored.messages.every((other) => other === message || other.text === null)) {
      this.#threads.delete(threadId);
    } else if (message.number === 1) {
      const emptied = { ...message, text: null, editedAt: null };
      stored.messages = stored.messages.map((known) => (known === message ? emptied : known));
    } else {
      stored.messages = stored.messages.filter((known) => known !== message);
    }
    this.#discussionCount += 1;
  }

  #deleteThread(person: DiscussionParticipant, canDeleteAnybodys: boolean, threadId: string): void {
    const { thread, messages } = this.#threadWith(threadId);
    const isOwn =
      thread.startedBy?.id === person.id &&
      messages.every((message) => message.author?.id === person.id);
    if (!isOwn && !canDeleteAnybodys) {
      throw forbidden("Your access to this diagram does not allow this.");
    }
    this.#threads.delete(threadId);
    this.#discussionCount += 1;
  }

  #setThreadStatus(
    person: DiscussionParticipant,
    threadId: string,
    status: DiscussionStatus,
  ): DiscussionThread {
    const stored = this.#threadWith(threadId);
    if (stored.thread.status !== status) {
      const isResolved = status === "resolved";
      stored.thread = {
        ...stored.thread,
        status,
        resolvedBy: isResolved ? person : null,
        resolvedAt: isResolved ? this.#now().toISOString() : null,
      };
      this.#discussionCount += 1;
    }
    return stored.thread;
  }

  #attachThread(threadId: string, anchor: DiscussionAnchor): DiscussionThread {
    const stored = this.#threadWith(threadId);
    if (!this.#hasObject(anchor)) {
      throw anchorNotFound();
    }
    if (anchorKey(stored.thread.anchor) !== anchorKey(anchor)) {
      stored.thread = { ...stored.thread, anchor, lastAnchorName: null };
      this.#discussionCount += 1;
    }
    return stored.thread;
  }

  #listThreads(
    person: DiscussionParticipant,
    status: DiscussionStatus,
    cursor: string | null,
    object: DiscussedObjectId | null,
  ): ThreadListPage {
    const readBefore = this.#readBeforeOf(person);
    const before = cursor === null ? Number.POSITIVE_INFINITY : Number(cursor);
    const found = [...this.#threads.values()]
      .filter(
        (stored) =>
          stored.thread.status === status &&
          placeOf(stored) < before &&
          (object === null || anchorKey(stored.thread.anchor) === anchorKey(object)),
      )
      .sort((first, second) => placeOf(second) - placeOf(first));
    const onPage = found.slice(0, threadsOnPage);
    const last = onPage.at(-1);
    return {
      threads: onPage.map((stored) => listedThreadOf(stored, person, readBefore)),
      nextCursor: last !== undefined && found.length > threadsOnPage ? String(placeOf(last)) : null,
      discussionCount: this.#discussionCount,
    };
  }

  #readSummary(person: DiscussionParticipant): DiscussionSummary {
    const readBefore = this.#readBeforeOf(person);
    const numbersByAnchor = new Map<string, AnchorNumbers>();
    let unreadCount = 0;
    for (const stored of this.#threads.values()) {
      const { anchor, status } = stored.thread;
      const unreadHere = isUnread(stored, person, readBefore) ? 1 : 0;
      unreadCount += unreadHere;
      if (status === "open") {
        const numbers = numbersByAnchor.get(anchorKey(anchor));
        numbersByAnchor.set(anchorKey(anchor), {
          anchor,
          openCount: (numbers?.openCount ?? 0) + 1,
          unreadCount: (numbers?.unreadCount ?? 0) + unreadHere,
        });
      }
    }
    return {
      anchors: [...numbersByAnchor.values()],
      unreadCount,
      discussionCount: this.#discussionCount,
    };
  }

  #readThread(threadId: string, cursor: string | null): ThreadPage {
    const { thread, messages } = this.#threadWith(threadId);
    const before = cursor === null ? Number.POSITIVE_INFINITY : Number(cursor);
    const found = messages.filter((message) => message.number < before);
    const onPage = found.slice(-messagesOnPage);
    return {
      thread,
      messages: onPage.map(messageOf),
      nextCursor: found.length > messagesOnPage ? String(onPage[0]?.number) : null,
    };
  }

  /** The first look at a diagram's discussions makes all that is there count as read (DS-03.6). */
  #readBeforeOf(person: DiscussionParticipant): number {
    const readBefore = this.#readBefore.get(person.id) ?? this.#discussionCount;
    this.#readBefore.set(person.id, readBefore);
    return readBefore;
  }

  #newMessage(
    author: DiscussionParticipant,
    number: number,
    { messageId, text }: NewMessage,
  ): StoredMessage {
    this.#discussionCount += 1;
    return {
      id: messageId,
      number,
      author,
      text,
      createdAt: this.#now().toISOString(),
      editedAt: null,
      storedAtCount: this.#discussionCount,
    };
  }

  #threadWith(threadId: string): StoredThread {
    const stored = this.#threads.get(threadId);
    if (stored === undefined) {
      throw notFound("No discussion has this id.");
    }
    return stored;
  }

  #threadOfMessage(messageId: string): StoredThread | null {
    for (const stored of this.#threads.values()) {
      if (stored.messages.some((message) => message.id === messageId)) {
        return stored;
      }
    }
    return null;
  }
}

/** A message as an answer has it, a new object each time. */
function messageOf(stored: StoredMessage): DiscussionMessage {
  const { id, number, author, text, createdAt, editedAt } = stored;
  return { id, number, author, text, createdAt, editedAt };
}

function messageIn(stored: StoredThread, messageId: string): StoredMessage {
  const message = stored.messages.find((known) => known.id === messageId);
  if (message === undefined) {
    throw notFound("No message of this discussion has this id.");
  }
  return message;
}

/** A deleted first message is missing for whoever wants to change or delete it. */
function messageWithTextIn(stored: StoredThread, messageId: string): StoredMessage {
  const message = messageIn(stored, messageId);
  if (message.text === null) {
    throw notFound("No message of this discussion has this id.");
  }
  return message;
}

/** The place in the list: when the newest message was stored. */
const placeOf = (stored: StoredThread): number => stored.messages.at(-1)?.storedAtCount ?? 0;

function isUnread(
  stored: StoredThread,
  person: DiscussionParticipant,
  readBefore: number,
): boolean {
  const readNumber = stored.readNumbers.get(person.id) ?? 0;
  return stored.messages.some(
    (message) =>
      message.text !== null &&
      message.author?.id !== person.id &&
      message.number > readNumber &&
      message.storedAtCount > readBefore,
  );
}

function listedThreadOf(
  stored: StoredThread,
  person: DiscussionParticipant,
  readBefore: number,
): ListedThread {
  const { thread, messages } = stored;
  const firstText = messages[0]?.text ?? null;
  const newestMessage = messages.at(-1);
  return {
    id: thread.id,
    anchor: thread.anchor,
    firstMessageBeginning:
      firstText === null ? null : [...firstText].slice(0, beginningLength).join(""),
    answerCount: messages.length - 1,
    newestMessage: {
      author: newestMessage?.author ?? null,
      createdAt: newestMessage?.createdAt ?? thread.startedAt,
    },
    isUnread: isUnread(stored, person, readBefore),
    lastAnchorName: thread.lastAnchorName,
  };
}

const anchorKey = (anchor: DiscussionAnchor): string =>
  anchor.kind === "diagram" ? anchor.kind : `${anchor.kind} ${anchor.id}`;

function checkText(text: string): void {
  let error: FieldError | null = null;
  if (text.trim() === "") {
    error = { code: "text_required", message: "Write a message." };
  } else if ([...text].length > longestText) {
    error = { code: "text_too_long", message: "Use at most 10,000 characters." };
  } else if (text.includes("\0")) {
    error = {
      code: "text_invalid",
      message: "The text has a character that cannot be stored (U+0000).",
    };
  }
  if (error !== null) {
    throw new AuthRequestError({
      code: "invalid_fields",
      message: "Some fields need changes.",
      status: 422,
      fields: { text: error },
    });
  }
}

const notFound = (message: string) =>
  new AuthRequestError({ code: "not_found", message, status: 404 });

const forbidden = (message: string) =>
  new AuthRequestError({ code: "forbidden", message, status: 403 });

const idTaken = () =>
  new AuthRequestError({ code: "id_taken", message: "This id is already in use.", status: 409 });

const anchorNotFound = () =>
  new AuthRequestError({
    code: "anchor_not_found",
    message: "The diagram has no such object any more.",
    status: 422,
  });
