// The chats with the assistant in the browser's storage (AI-09.1, AI-09.3).
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { beforeEach, expect, test, vi } from "vitest";

import type { AnswerContents } from "#lib/features/assistant/assistant-chat-state.svelte.ts";
import type { AssistantAnswer, ChatMessage } from "#lib/features/assistant/assistant-chat.ts";

import {
  assistantChatsDatabase,
  assistantChatsStoreNames,
  AssistantChats,
  type ChatEvent,
  type KeptChat,
} from "./assistant-chats.ts";
import {
  openPlannedDatabase,
  requestResult,
  sharedDatabaseConnection,
} from "./browser-database.ts";

vi.stubGlobal("IDBKeyRange", IDBKeyRange);

const adasShop = { accountId: "ada", diagramId: "shop" };
const adasBlog = { accountId: "ada", diagramId: "blog" };
const beasShop = { accountId: "bea", diagramId: "shop" };

let database: () => Promise<IDBDatabase>;
beforeEach(() => {
  const databaseFactory = new IDBFactory();
  database = sharedDatabaseConnection(() =>
    openPlannedDatabase(assistantChatsDatabase, databaseFactory),
  );
});

const answer = (id: string): AssistantAnswer => ({
  id,
  author: "assistant",
  text: `The answer ${id}`,
  status: "finished",
  addedTableCount: 0,
  suggestion: null,
  leftOutReasons: [],
});

const contentsWith = (tableId: string): AnswerContents => ({
  changes: {
    operations: [{ op: "table.delete", id: tableId }],
    needsIds: false,
    names: { [tableId]: "orders" },
  },
  findings: [],
  layout: null,
});

function chatWith(...answerIds: string[]): KeptChat {
  const messages: ChatMessage[] = answerIds.flatMap((id): ChatMessage[] => [
    { id: `question ${id}`, author: "person", text: `The question ${id}` },
    answer(id),
  ]);
  return {
    messages,
    contents: new Map(answerIds.map((id) => [id, { contents: contentsWith(id), continued: null }])),
  };
}

const read = (owner: typeof adasShop) => new AssistantChats(database).read(owner);

async function storedKeyCount(): Promise<number> {
  const storeNames = Object.values(assistantChatsStoreNames);
  const transaction = (await database()).transaction(storeNames, "readonly");
  const counts = await Promise.all(
    storeNames.map((storeName) => requestResult(transaction.objectStore(storeName).count())),
  );
  return counts.reduce((sum, count) => sum + count, 0);
}

test("AI-09.1 a chat is there again with what its answers have, for its account and diagram only", async () => {
  const chat = chatWith("a", "b");
  await new AssistantChats(database).write(adasShop, chat);
  const kept = await read(adasShop);
  expect(kept?.messages).toEqual(chat.messages);
  expect(kept?.contents.get("b")).toMatchObject({ contents: contentsWith("b"), continued: null });
  expect(await read(beasShop)).toBeNull();
  expect(await read(adasBlog)).toBeNull();
});

test("the newest whole chat takes the place of another tab's, with everything its answers have", async () => {
  const here = new AssistantChats(database);
  const there = new AssistantChats(database);
  const chat = chatWith("a", "b");
  await here.write(adasShop, chat);
  await there.write(adasShop, chatWith("c"));
  expect([...(await read(adasShop))!.contents.keys()]).toEqual(["c"]);
  // Nothing of it changed here since, but the other tab took it out.
  await here.write(adasShop, chat);
  const kept = await read(adasShop);
  expect(kept?.messages).toEqual(chat.messages);
  expect([...kept!.contents.keys()].sort()).toEqual(["a", "b"]);
});

test("the changes of the oldest answers go first when a chat gets too large, and no message does", async () => {
  const chat = chatWith("a", "b", "c");
  const laterContents = {
    contents: contentsWith("c"),
    continued: { answerId: "b", changes: null },
  };
  const contents = new Map(chat.contents).set("c", laterContents);
  const oneLength = JSON.stringify({ contents: contentsWith("a"), continued: null }).length;
  const chats = new AssistantChats(database, oneLength * 2.5);
  await chats.write(adasShop, { ...chat, contents });
  const kept = await read(adasShop);
  expect(kept?.messages).toHaveLength(6);
  const hasChanges = (id: string) => kept?.contents.get(id)?.contents.changes !== null;
  expect([hasChanges("a"), hasChanges("b"), hasChanges("c")]).toEqual([false, true, true]);

  // The newest one keeps them whatever they have.
  await new AssistantChats(database, 1).write(adasShop, chat);
  const smallest = await read(adasShop);
  expect(smallest?.contents.get("c")?.contents.changes).not.toBeNull();
  expect(smallest?.contents.get("b")?.contents.changes).toBeNull();
});

test("a finding whose change is too large to keep stays, and says that its change is gone", async () => {
  const finding = { title: "No index", reason: "Slow.", tableIds: [], unknownTables: [] };
  const operations = [{ op: "table.delete" as const, id: "a" }];
  const chat = chatWith("a", "b");
  const contents = new Map(chat.contents).set("a", {
    contents: { ...contentsWith("a"), findings: [{ ...finding, operations }, finding] },
    continued: null,
  });
  await new AssistantChats(database, 1).write(adasShop, { ...chat, contents });
  const kept = await read(adasShop);
  expect(kept?.contents.get("a")?.contents.findings).toEqual([
    { ...finding, isChangeLost: true },
    finding,
  ]);
});

test("AI-09.3 a new chat, signing out and a deleted diagram each leave nothing of theirs", async () => {
  const chats = new AssistantChats(database);
  const writeAll = async () => {
    for (const owner of [adasShop, adasBlog, beasShop]) {
      await chats.write(owner, chatWith("a"));
    }
  };
  await writeAll();
  await chats.remove(adasShop);
  expect([await read(adasShop), await read(adasBlog), await read(beasShop)]).toEqual([
    null,
    expect.anything(),
    expect.anything(),
  ]);

  await writeAll();
  await chats.removeOfAccount("ada");
  expect(await read(beasShop)).not.toBeNull();
  expect(await storedKeyCount()).toBe(2);

  await writeAll();
  await chats.removeOfDiagram("shop");
  expect(await read(adasBlog)).not.toBeNull();
  expect(await storedKeyCount()).toBe(2);
});

test("AI-09.3 other tabs are told what became of their chat, and nobody hears of one's own writes", async () => {
  const here = new AssistantChats(database);
  const there = new AssistantChats(database);
  const heardHere: ChatEvent[] = [];
  const heardThere: ChatEvent[] = [];
  const stopHere = here.follow(adasShop, (event) => heardHere.push(event));
  const stopThere = there.follow(adasShop, (event) => heardThere.push(event));
  try {
    await here.write(adasShop, chatWith("a"), { isTold: false });
    await here.write(beasShop, chatWith("a"));
    await here.write(adasShop, chatWith("a"));
    await here.removeOfAccount("bea");
    await here.removeOfAccount("ada");
    await vi.waitFor(() => expect(heardThere).toEqual(["written", "removed"]));
    expect(heardHere).toEqual([]);
  } finally {
    stopHere();
    stopThere();
  }
});

test("AI-09.5 storage that is not allowed fails with the reason", async () => {
  const chats = new AssistantChats(() =>
    openPlannedDatabase(assistantChatsDatabase, {
      open: () => {
        throw new DOMException("Not here", "SecurityError");
      },
    } as unknown as IDBFactory),
  );
  await expect(chats.read(adasShop)).rejects.toMatchObject({ problem: "blocked" });
  await expect(chats.write(adasShop, chatWith("a"))).rejects.toMatchObject({ problem: "blocked" });
});
