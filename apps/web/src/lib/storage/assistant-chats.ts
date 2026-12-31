// The chats with the assistant (AI-09), kept in this browser only (D32): one for each account and
// diagram. They have a database of their own, which nothing opens but the assistant's panel and what
// deletes its chats, so the static app has nothing of them. The messages are one record; what an answer
// has beside its text is a record for each answer, since it can have megabytes and seldom changes.
import { newObjectId } from "#lib/core";
import type {
  AnswerContents,
  ContinuedAnswer,
} from "#lib/features/assistant/assistant-chat-state.svelte.ts";
import type { ChatMessage } from "#lib/features/assistant/assistant-chat.ts";

import {
  abortQuietly,
  openPlannedDatabase,
  requestResult,
  sharedDatabaseConnection,
  transactionDone,
  type DatabasePlan,
} from "./browser-database.ts";
import { storageName } from "./storage-names.ts";
import { toStorageError } from "./storage-adapter.ts";

export const assistantChatsStoreNames = {
  /** ChatRecord, keyed by the account and the diagram. */
  chats: "chats",
  /** The JSON text of a KeptContents, keyed by the account, the diagram and the answer. */
  answerContents: "answerContents",
} as const;

/** Raise the version by one with an upgrade step whenever the stores change. */
export const assistantChatsDatabase: DatabasePlan = {
  name: storageName("dbtablesketch-assistant"),
  version: 1,
  upgrade: (database, oldVersion) => {
    if (oldVersion < 1) {
      database.createObjectStore(assistantChatsStoreNames.chats, {
        keyPath: ["accountId", "diagramId"],
      });
      database.createObjectStore(assistantChatsStoreNames.answerContents);
    }
  },
};

/**
 * The most characters that the contents of a chat's answers may have together. A suggestion can have
 * 10 MB. Over it the changes of the oldest answers go first, while their messages stay.
 */
export const mostContentCharacters = 40_000_000;

export type ChatOwner = { accountId: string; diagramId: string };

/** What an answer has beside its text, and what it goes on from. */
export type KeptContents = { contents: AnswerContents; continued: ContinuedAnswer | null };

export type KeptChat = {
  messages: readonly ChatMessage[];
  /** By the answer's id; only answers that have any. */
  contents: ReadonlyMap<string, KeptContents>;
};

/** What another tab, or another page of this one, did with a chat. */
export type ChatEvent = "written" | "removed";

type ChatRecord = ChatOwner & { messages: readonly ChatMessage[] };

/** What is told to the other tabs: ids only, and never a text. */
type ChatNotice = { kind: ChatEvent; senderId: string; accountId?: string; diagramId?: string };

/** What was stored of an answer last. */
type StoredContents = KeptContents & { length: number; isWhole: boolean };

const channelName = storageName("dbtablesketch-assistant-chats");

/** Every key that begins with these parts. */
const keysUnder = (...parts: string[]) => IDBKeyRange.bound(parts, [...parts, []]);

const isSameContents = (first: KeptContents, second: KeptContents) =>
  first.contents === second.contents && first.continued === second.continued;

/** Without the changes. That an earlier answer had some is kept, since only one may be applied. */
function withoutChanges({ contents, continued }: KeptContents): KeptContents {
  const hadChanges = continued !== null && continued.changes !== null;
  return {
    contents: {
      ...contents,
      changes: null,
      findings: contents.findings.map(({ operations, ...finding }) =>
        operations === undefined ? finding : { ...finding, isChangeLost: true },
      ),
    },
    continued: hadChanges
      ? { ...continued, changes: { operations: [], needsIds: false, names: {} } }
      : continued,
  };
}

export class AssistantChats {
  readonly #database: () => Promise<IDBDatabase>;
  readonly #mostContentCharacters: number;
  readonly #senderId = newObjectId();
  /** By the answer's id, for the chat this object read or wrote last. */
  #stored = new Map<string, StoredContents>();

  constructor(
    database: () => Promise<IDBDatabase> = sharedDatabaseConnection(() =>
      openPlannedDatabase(assistantChatsDatabase),
    ),
    mostCharacters = mostContentCharacters,
  ) {
    this.#database = database;
    this.#mostContentCharacters = mostCharacters;
  }

  async read({ accountId, diagramId }: ChatOwner): Promise<KeptChat | null> {
    try {
      const { chats, answerContents } = assistantChatsStoreNames;
      const transaction = (await this.#database()).transaction([chats, answerContents], "readonly");
      const range = keysUnder(accountId, diagramId);
      const [record, keys, texts] = await Promise.all([
        requestResult<ChatRecord | undefined>(
          transaction.objectStore(chats).get([accountId, diagramId]),
        ),
        requestResult(transaction.objectStore(answerContents).getAllKeys(range)),
        requestResult<string[]>(transaction.objectStore(answerContents).getAll(range)),
      ]);
      if (record === undefined) {
        return null;
      }
      this.#stored = new Map(
        texts.map((text, index) => {
          const kept = JSON.parse(text) as KeptContents;
          return [answerIdOf(keys[index]!), { ...kept, length: text.length, isWhole: true }];
        }),
      );
      return { messages: record.messages, contents: this.#stored };
    } catch (error) {
      throw toStorageError(error, "The chat could not be read.");
    }
  }

  /**
   * Stores the whole chat in place of what is there, also of what another tab wrote: the newest one
   * wins. Other tabs are told unless `isTold` is false.
   */
  async write(
    { accountId, diagramId }: ChatOwner,
    { messages, contents }: KeptChat,
    { isTold = true } = {},
  ): Promise<void> {
    let transaction: IDBTransaction | null = null;
    try {
      const { chats, answerContents } = assistantChatsStoreNames;
      const plannedContents = this.#planContents(messages, contents);
      transaction = (await this.#database()).transaction([chats, answerContents], "readwrite");
      const written = transactionDone(transaction);
      // Handled while the keys are read; it is awaited at the end.
      written.catch(() => undefined);
      const record: ChatRecord = { accountId, diagramId, messages };
      transaction.objectStore(chats).put(record);
      const store = transaction.objectStore(answerContents);
      const storedKeys = await requestResult(store.getAllKeys(keysUnder(accountId, diagramId)));
      const storedIds = new Set(storedKeys.map(answerIdOf));
      for (const [answerId, { planned, text }] of plannedContents) {
        if (text !== null || !storedIds.has(answerId)) {
          store.put(text ?? textOf(planned), [accountId, diagramId, answerId]);
        }
        storedIds.delete(answerId);
      }
      for (const answerId of storedIds) {
        store.delete([accountId, diagramId, answerId]);
      }
      await written;
      this.#stored = new Map(
        [...plannedContents].map(([answerId, { planned }]) => [answerId, planned]),
      );
      if (isTold) {
        this.#tell({ kind: "written", accountId, diagramId });
      }
    } catch (error) {
      // All of the chat or nothing, so the messages never stand without what their answers have.
      if (transaction !== null) {
        abortQuietly(transaction);
      }
      throw toStorageError(error, "The chat could not be stored.");
    }
  }

  async remove({ accountId, diagramId }: ChatOwner, { isTold = true } = {}): Promise<void> {
    await this.#removeRecords((key) => key[0] === accountId && key[1] === diagramId);
    if (isTold) {
      this.#tell({ kind: "removed", accountId, diagramId });
    }
  }

  /** The person signed out in this browser (AI-09.3). */
  async removeOfAccount(accountId: string): Promise<void> {
    await this.#removeRecords((key) => key[0] === accountId);
    this.#tell({ kind: "removed", accountId });
  }

  /** The diagram is deleted: the chats of every account about it go. */
  async removeOfDiagram(diagramId: string): Promise<void> {
    await this.#removeRecords((key) => key[1] === diagramId);
    this.#tell({ kind: "removed", diagramId });
  }

  /** Tells what others do with this chat, and gives what stops it. */
  follow({ accountId, diagramId }: ChatOwner, listener: (event: ChatEvent) => void): () => void {
    if (typeof BroadcastChannel !== "function") {
      return () => {};
    }
    const channel = new BroadcastChannel(channelName);
    channel.addEventListener("message", ({ data }: MessageEvent<ChatNotice>) => {
      const isAboutIt =
        (data.accountId ?? accountId) === accountId && (data.diagramId ?? diagramId) === diagramId;
      if (data.senderId !== this.#senderId && isAboutIt) {
        listener(data.kind);
      }
    });
    return () => channel.close();
  }

  /** What to store of each answer, with its text where it is not stored already. */
  #planContents(
    messages: readonly ChatMessage[],
    contents: KeptChat["contents"],
  ): Map<string, { planned: StoredContents; text: string | null }> {
    const plannedContents = new Map<string, { planned: StoredContents; text: string | null }>();
    let characterCount = 0;
    let isFull = false;
    for (const { id } of messages.toReversed()) {
      const kept = contents.get(id);
      if (kept === undefined) {
        continue;
      }
      const stored = this.#stored.get(id);
      const isStored = stored !== undefined && isSameContents(stored, kept);
      const plan = (isWhole: boolean) => {
        if (isStored && stored.isWhole === isWhole) {
          return { planned: stored, text: null };
        }
        const text = textOf({ ...kept, isWhole });
        return { planned: { ...kept, length: text.length, isWhole }, text };
      };
      let planned = plan(!isFull);
      // The newest answer keeps its changes whatever they have.
      if (
        !isFull &&
        plannedContents.size > 0 &&
        characterCount + planned.planned.length > this.#mostContentCharacters
      ) {
        isFull = true;
        planned = plan(false);
      }
      characterCount += planned.planned.length;
      plannedContents.set(id, planned);
    }
    return plannedContents;
  }

  async #removeRecords(isRemoved: (key: string[]) => boolean): Promise<void> {
    try {
      const storeNames = Object.values(assistantChatsStoreNames);
      const transaction = (await this.#database()).transaction(storeNames, "readwrite");
      const written = transactionDone(transaction);
      written.catch(() => undefined);
      await Promise.all(
        storeNames.map(async (storeName) => {
          const store = transaction.objectStore(storeName);
          for (const key of (await requestResult(store.getAllKeys())) as string[][]) {
            if (isRemoved(key)) {
              store.delete(key);
            }
          }
        }),
      );
      await written;
      this.#stored = new Map();
    } catch (error) {
      throw toStorageError(error, "The chat could not be deleted.");
    }
  }

  #tell(notice: Omit<ChatNotice, "senderId">): void {
    if (typeof BroadcastChannel === "function") {
      const channel = new BroadcastChannel(channelName);
      channel.postMessage({ ...notice, senderId: this.#senderId } satisfies ChatNotice);
      channel.close();
    }
  }
}

function answerIdOf(key: IDBValidKey): string {
  return (key as string[])[2]!;
}

function textOf({ contents, continued, isWhole }: KeptContents & { isWhole: boolean }): string {
  const kept: KeptContents = { contents, continued };
  return JSON.stringify(isWhole ? kept : withoutChanges(kept));
}
