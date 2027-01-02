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

import { beginningOfMessage } from "./mention-text.ts";

const threadsOnPage = 50;
const messagesOnPage = 100;
const longestText = 10_000;

type StoredMessage = Omit<DiscussionMessage, "mentions"> & {
  storedAtCount: number;
  /** Whom it mentions without their having seen it, by their id, and since which count. */
  unreadMentions: Map<string, number>;
};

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
  /** Everybody who can open the diagram, and so be mentioned by the others. */
  people?: DiscussionParticipant[];
};

export class FakeDiscussions {
  readonly #threads = new Map<string, StoredThread>();
  /** The count up to which each person has read everything, by their id. */
  readonly #readBefore = new Map<string, number>();
  readonly #now: () => Date;
  readonly #hasObject: (anchor: DiscussionAnchor) => boolean;
  #people: DiscussionParticipant[];
  /** Those who can open it no more. What mentions them still has their names. */
  readonly #removedIds = new Set<string>();
  #discussionCount = 0;

  constructor(options: FakeDiscussionsOptions = {}) {
    this.#now = options.now ?? (() => new Date());
    this.#hasObject = options.hasObject ?? (() => true);
    this.#people = options.people ?? [];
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
      readPeople: async () => {
        requireComment();
        return this.#mentionableBy(person);
      },
      markAllRead: async (discussionCount) => {
        const readBefore = Math.min(discussionCount, this.#discussionCount);
        this.#readBefore.set(person.id, Math.max(readBefore, this.#readBeforeOf(person)));
        for (const { unreadMentions } of this.#storedMessages()) {
          if ((unreadMentions.get(person.id) ?? Number.POSITIVE_INFINITY) <= readBefore) {
            unreadMentions.delete(person.id);
          }
        }
      },
      readThread: async (threadId, cursor) => this.#readThread(threadId, cursor),
      markThreadRead: async (threadId, messageId) => {
        const stored = this.#threadWith(threadId);
        const { number } = messageIn(stored, messageId);
        const readNumber = Math.max(number, stored.readNumbers.get(person.id) ?? 0);
        stored.readNumbers.set(person.id, readNumber);
        for (const message of stored.messages) {
          if (message.number <= number) {
            message.unreadMentions.delete(person.id);
          }
        }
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

  /** Gives somebody another name, which every mention of them has from then on. */
  renamePerson(personId: string, name: string): void {
    this.#people = this.#people.map((person) =>
      person.id === personId ? { ...person, name } : person,
    );
  }

  /** Takes somebody's access away, after which nobody can newly mention them. */
  removePerson(personId: string): void {
    this.#removedIds.add(personId);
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
        text: message.text?.replaceAll(`@{${personId}}`, "@{deleted}") ?? null,
      }));
    }
    this.#people = this.#people.filter(({ id }) => id !== personId);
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
      return { thread: known.thread, messages: [this.#messageOf(firstMessage)] };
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
    return { thread, messages: [this.#messageOf(message)] };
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
      return this.#messageOf(known);
    }
    const message = this.#newMessage(person, stored.lastNumber + 1, newMessage);
    stored.lastNumber += 1;
    stored.messages.push(message);
    stored.thread = { ...stored.thread, status: "open", resolvedBy: null, resolvedAt: null };
    return this.#messageOf(message);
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
      return this.#messageOf(message);
    }
    const mentionedBefore = new Set(this.#mentionedIn(message.text));
    const mentionedNow = this.#mentionedIn(text);
    const newlyMentioned = mentionedNow.filter((id) => !mentionedBefore.has(id));
    this.#requireMentionable(person, newlyMentioned);
    const unreadMentions = new Map([
      ...[...message.unreadMentions].filter(([id]) => mentionedNow.includes(id)),
      ...newlyMentioned.map((id) => [id, this.#discussionCount + 1] as const),
    ]);
    const changed = { ...message, text, unreadMentions, editedAt: this.#now().toISOString() };
    stored.messages = stored.messages.map((known) => (known === message ? changed : known));
    this.#discussionCount += 1;
    return this.#messageOf(changed);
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
      const emptied = { ...message, text: null, unreadMentions: new Map(), editedAt: null };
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
      threads: onPage.map((stored) => this.#listedThreadOf(stored, person, readBefore)),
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
      canvasThreads: [],
      unreadCanvasThreadCount: 0,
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
      messages: onPage.map((message) => this.#messageOf(message)),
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
    const mentioned = this.#mentionedIn(text);
    this.#requireMentionable(author, mentioned);
    this.#discussionCount += 1;
    return {
      id: messageId,
      number,
      author,
      text,
      createdAt: this.#now().toISOString(),
      editedAt: null,
      storedAtCount: this.#discussionCount,
      unreadMentions: new Map(mentioned.map((id) => [id, this.#discussionCount])),
    };
  }

  #mentionableBy(person: DiscussionParticipant): DiscussionParticipant[] {
    return this.#people.filter(({ id }) => id !== person.id && !this.#removedIds.has(id));
  }

  /** The ids in a text, each once; `deleted` is nobody's. */
  #mentionedIn(text: string | null): string[] {
    const ids = [...(text ?? "").matchAll(/@\{([\w-]+)\}/g)].map(([, id]) => id ?? "");
    return [...new Set(ids)].filter((id) => id !== "deleted");
  }

  #requireMentionable(person: DiscussionParticipant, ids: string[]): void {
    const mentionable = this.#mentionableBy(person);
    if (ids.some((id) => !mentionable.some((known) => known.id === id))) {
      throw mentionNotAllowed();
    }
  }

  #storedMessages(): StoredMessage[] {
    return [...this.#threads.values()].flatMap(({ messages }) => messages);
  }

  /** A message as an answer has it, a new object each time. */
  #messageOf(stored: StoredMessage): DiscussionMessage {
    const { id, number, author, text, createdAt, editedAt } = stored;
    const mentioned = this.#mentionedIn(text);
    const mentions = this.#people.filter((person) => mentioned.includes(person.id));
    return { id, number, author, text, mentions, createdAt, editedAt };
  }

  #listedThreadOf(
    stored: StoredThread,
    person: DiscussionParticipant,
    readBefore: number,
  ): ListedThread {
    const { thread, messages } = stored;
    const [firstMessage] = messages;
    const newestMessage = messages.at(-1);
    return {
      id: thread.id,
      anchor: thread.anchor,
      ...beginningOfMessage(
        firstMessage === undefined ? { text: null, mentions: [] } : this.#messageOf(firstMessage),
      ),
      answerCount: messages.length - 1,
      newestMessage: {
        author: newestMessage?.author ?? null,
        createdAt: newestMessage?.createdAt ?? thread.startedAt,
      },
      isUnread: isUnread(stored, person, readBefore),
      lastAnchorName: thread.lastAnchorName,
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
      message.unreadMentions.has(person.id) ||
      (message.text !== null &&
        message.author?.id !== person.id &&
        message.number > readNumber &&
        message.storedAtCount > readBefore),
  );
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

const mentionNotAllowed = () =>
  new AuthRequestError({
    code: "mention_not_allowed",
    message: "Somebody in this message cannot be mentioned here.",
    status: 422,
  });
