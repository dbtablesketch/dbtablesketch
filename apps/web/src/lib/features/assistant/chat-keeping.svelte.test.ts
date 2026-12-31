// A chat over the storage that keeps it (AI-09): what is there after a reload, what is sent of a long
// one, and two tabs with the same chat.
import type { Operation } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type { AnswerEvent, AssistantQuestion } from "#lib/server-api/assistant-client.ts";
import type { ChatEvent, KeptChat } from "#lib/storage/assistant-chats.ts";

import type { AppliedChanges } from "./applied-suggestions.ts";
import { AssistantChatState } from "./assistant-chat-state.svelte.ts";
import type { AssistantAnswer, ChatMessage, SuggestionCounts } from "./assistant-chat.ts";
import { keepingDelayMilliseconds, type ChatPlace } from "./chat-keeper.svelte.ts";

const provider = { host: "api.example.com", model: "example-model" };
const counts: SuggestionCounts = {
  changes: [{ kind: "table", mark: "added", count: 1 }],
  layoutChangeCount: 0,
};
const rename = (id: string): Operation => ({ op: "table.update", id, set: { name: `new ${id}` } });
const text = (words: string): AnswerEvent => ({ type: "text", text: words });
const suggestion = (id: string): AnswerEvent => ({
  type: "suggestion",
  operations: [rename(id)],
  addedTableCount: 0,
});
const settle = () => vi.advanceTimersByTimeAsync(0);
const whenKept = () => vi.advanceTimersByTimeAsync(keepingDelayMilliseconds);

/** A browser's storage with one chat, as texts, so nothing is shared with the page. */
class FakeStorage {
  isFull = false;
  storedText: string | null = null;
  writeCount = 0;
  readonly #tabs = new Set<(event: ChatEvent) => void>();

  get storedMessages(): ChatMessage[] {
    return (JSON.parse(this.storedText ?? '{"messages":[]}') as { messages: ChatMessage[] })
      .messages;
  }

  /** Somebody signs out, or deletes the diagram. */
  removeElsewhere(): void {
    this.storedText = null;
    this.#tabs.forEach((tell) => tell("removed"));
  }

  openTab(): ChatPlace {
    let ownListener: ((event: ChatEvent) => void) | null = null;
    const tellOthers = (event: ChatEvent) =>
      this.#tabs.forEach((tell) => {
        if (tell !== ownListener) {
          tell(event);
        }
      });
    return {
      read: async () => {
        if (this.storedText === null) {
          return null;
        }
        const { messages, contents } = JSON.parse(this.storedText);
        return { messages, contents: new Map(contents) } as KeptChat;
      },
      write: async ({ messages, contents }, { isTold }) => {
        if (this.isFull) {
          throw new DOMException("No room", "QuotaExceededError");
        }
        this.writeCount += 1;
        this.storedText = JSON.stringify({ messages, contents: [...contents] });
        if (isTold) {
          tellOthers("written");
        }
      },
      remove: async ({ isTold }) => {
        this.storedText = null;
        if (isTold) {
          tellOthers("removed");
        }
      },
      follow: (listener) => {
        ownListener = listener;
        this.#tabs.add(listener);
        return () => this.#tabs.delete(listener);
      },
    };
  }
}

/** The chat in a tab, whose answers the test gives event by event. */
async function openTab(storage: FakeStorage) {
  const questions: AssistantQuestion[] = [];
  const reviewed: (readonly Operation[])[] = [];
  let giveEvent: (event: AnswerEvent | "end") => void = () => {};
  let endReview: (applied: AppliedChanges | null) => void = () => {};
  const chat = new AssistantChatState({
    provider,
    messagesLeft: null,
    readProvider: async () => provider,
    hasConsent: () => true,
    keepConsent: () => {},
    closedReason: () => null,
    whenStored: async () => 1,
    selectedTableIds: () => [],
    ask: async function* (question) {
      questions.push(question);
      const waiting: (AnswerEvent | "end")[] = [];
      let wake = () => {};
      giveEvent = (event) => {
        waiting.push(event);
        wake();
      };
      for (;;) {
        const event = waiting.shift();
        if (event === "end") {
          return;
        } else if (event === undefined) {
          await new Promise<void>((resolve) => (wake = resolve));
        } else {
          yield event;
        }
      }
    },
    readNames: async () => () => ({}),
    reviewChanges: async ({ operations }) => {
      reviewed.push(operations);
      return { operations, counts };
    },
    checkFinding: async () => ({ state: "unfit", problem: "Not checked here." }),
    runChanges: async () => null,
    applyListed: async () => ({ problem: "Not applied here.", isOutdated: false }),
    followDiagram: () => () => {},
    showChanges: (_changes, signal) =>
      new Promise((resolve) => {
        endReview = resolve;
        signal.addEventListener("abort", () => resolve(null));
      }),
    arrange: async () => true,
    undoHistory: {
      nextSteps: () => ({ undoStep: 5, redoStep: null }),
      follow: () => () => {},
      undo: async () => {},
    },
    chatPlace: storage.openTab(),
  });
  await chat.open();
  await settle();
  const ask = async (words: string, ...events: (AnswerEvent | "end")[]) => {
    chat.draft = words;
    chat.send();
    await settle();
    for (const event of events) {
      giveEvent(event);
      await settle();
    }
  };
  const lastAnswer = () => chat.messages.at(-1) as AssistantAnswer;
  const apply = async () => {
    chat.viewChanges(lastAnswer().id);
    endReview({ counts, undoStep: 5 });
    await settle();
  };
  return {
    apply,
    ask,
    chat,
    give: (event: AnswerEvent | "end") => giveEvent(event),
    lastAnswer,
    questions,
    reviewed,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-30T10:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

test("AI-09.1 AI-07.4 after a reload the chat is there, and what was applied cannot be undone from it", async () => {
  const storage = new FakeStorage();
  const before = await openTab(storage);
  await before.ask("A shop", text("Here."), suggestion("a"), "end");
  await before.apply();
  await whenKept();

  const after = await openTab(storage);
  expect(after.chat.messages).toHaveLength(2);
  expect(after.lastAnswer()).toMatchObject({
    text: "Here.",
    status: "finished",
    suggestion: {
      state: "applied",
      counts,
      undoProblem: assistantMessages.undoProblems.historyGone,
    },
  });
  expect(after.chat.contentsOf(after.lastAnswer().id)?.changes?.operations).toEqual([rename("a")]);
  await after.ask("More");
  expect(after.questions[0]?.messages.map((message) => message.text)).toEqual([
    "A shop",
    "Here.",
    "More",
  ]);
});

const finding = { title: "No index", reason: "Slow.", tableIds: ["posts"], unknownTables: [] };

test("AI-04.6 what was dismissed is so after a reload too, and Show dismissed brings it back", async () => {
  const storage = new FakeStorage();
  const before = await openTab(storage);
  const findings = [{ ...finding, operations: [rename("a")] }, finding];
  await before.ask("Review it", { type: "findings", findings }, "end");
  await whenKept();
  before.chat.dismissFinding({ answerId: before.lastAnswer().id, position: 0 });
  await whenKept();

  const after = await openTab(storage);
  expect(after.lastAnswer().findings).toMatchObject([
    { hasChange: true, isDismissed: true },
    { hasChange: false, isDismissed: false },
  ]);
  expect(after.chat.tablesWithFindings).toMatchObject([{ tableId: "posts", findingCount: 1 }]);
  after.chat.showDismissedFindings(after.lastAnswer().id);
  await whenKept();
  const last = await openTab(storage);
  expect(last.chat.tablesWithFindings).toMatchObject([{ tableId: "posts", findingCount: 2 }]);
});

test("a chat from before there were cards has them, without a change", async () => {
  const storage = new FakeStorage();
  const before = await openTab(storage);
  await before.ask("Review it", { type: "findings", findings: [finding] }, "end");
  await whenKept();
  const stored = JSON.parse(storage.storedText!) as { messages: AssistantAnswer[] };
  delete stored.messages[1]!.findings;
  storage.storedText = JSON.stringify(stored);

  const after = await openTab(storage);
  expect(after.lastAnswer().findings).toMatchObject([{ title: "No index", hasChange: false }]);
});

test("AI-09.1 an answer that ran at a reload is a stopped one, whose whole parts are offered", async () => {
  const storage = new FakeStorage();
  const before = await openTab(storage);
  await before.ask("A shop", text("I begin"), {
    type: "part",
    operations: [rename("a")],
    addedTableCount: 1,
  });
  await whenKept();

  const after = await openTab(storage);
  expect(after.lastAnswer()).toMatchObject({
    text: "I begin",
    status: "stopped",
    suggestion: { state: "open", counts },
  });
  expect(after.reviewed).toEqual([[rename("a")]]);
});

test("AI-09.1 a reload right after Ask again leaves the old answer", async () => {
  const storage = new FakeStorage();
  const before = await openTab(storage);
  await before.ask("A shop", text("Old"), "end");
  before.chat.askAgain();
  await whenKept();
  expect((await openTab(storage)).lastAnswer()).toMatchObject({ text: "Old", status: "finished" });
  before.give(text("New"));
  await whenKept();
  expect((await openTab(storage)).lastAnswer()).toMatchObject({ text: "New", status: "stopped" });
});

test("AI-07.3 after a reload only the later one of two answers with the same changes can be viewed", async () => {
  const storage = new FakeStorage();
  const before = await openTab(storage);
  await before.ask("A shop", suggestion("a"), { type: "cut_off" }, "end");
  await before.apply();
  await whenKept();
  // The storage says that it was undone, as Undo says it.
  storage.storedText = storage.storedText!.replace('"state":"applied"', '"state":"undone"');
  const undone = await openTab(storage);
  undone.chat.continueAnswer();
  await settle();
  undone.give(suggestion("b"));
  undone.give("end");
  await whenKept();

  const after = await openTab(storage);
  const [, earlier, , later] = after.chat.messages as AssistantAnswer[];
  expect(earlier?.suggestion?.viewProblem).toBe(assistantMessages.isInLaterAnswer);
  expect(later?.suggestion?.viewProblem).toBeNull();
});

test("AI-09.3 /new empties the chat and the storage, and neither it nor anything before it is sent", async () => {
  const storage = new FakeStorage();
  const { ask, chat, questions } = await openTab(storage);
  await ask("A secret", text("Kept."), "end");
  await whenKept();
  expect(storage.storedText).toContain("A secret");
  await ask(" /new ");
  await whenKept();
  expect(chat.messages).toEqual([]);
  expect(chat.draft).toBe("");
  expect(storage.storedText).toBeNull();
  expect(questions).toHaveLength(1);
  await ask("Hello");
  expect(questions[1]?.messages).toEqual([{ author: "person", text: "Hello" }]);
});

test("AI-09.3 a new chat ends the answer that runs, and nothing of it is stored afterwards", async () => {
  const storage = new FakeStorage();
  const { ask, chat, give } = await openTab(storage);
  await ask("A secret", text("I begin"));
  chat.startNewChat();
  give(suggestion("a"));
  give("end");
  await vi.advanceTimersByTimeAsync(5000);
  expect(chat.messages).toEqual([]);
  expect(storage.storedText).toBeNull();
});

test("AI-09.3 signing out in another tab takes the chat out of this one, and no late write brings it back", async () => {
  const storage = new FakeStorage();
  const { ask, chat } = await openTab(storage);
  await ask("A secret", text("I begin"));
  storage.removeElsewhere();
  await vi.advanceTimersByTimeAsync(5000);
  expect(chat.messages).toEqual([]);
  expect(storage.storedText).toBeNull();
});

test("AI-09.4 a question takes the newest whole messages, and the chat says how many it leaves out", async () => {
  const { ask, chat, questions } = await openTab(new FakeStorage());
  await ask("One", text("a".repeat(59_000)), "end");
  expect(chat.unseenMessageCount).toBe(0);
  await ask("b".repeat(2000), text("Yes."), "end");
  expect(questions[1]?.messages).toEqual([{ author: "person", text: "b".repeat(2000) }]);
  expect(chat.unseenMessageCount).toBe(2);
});

test("AI-09.4 the storage keeps the newest 200 messages", async () => {
  const storage = new FakeStorage();
  const { ask, chat } = await openTab(storage);
  for (let number = 1; number <= 101; number += 1) {
    await ask(`Question ${number}`, text("Yes."), "end");
  }
  await whenKept();
  expect(chat.messages).toHaveLength(202);
  expect(storage.storedMessages).toHaveLength(200);
  expect(storage.storedMessages[0]?.text).toBe("Question 2");
});

test("AI-09.5 without room the chat goes on and says so, until there is room again", async () => {
  const storage = new FakeStorage();
  storage.isFull = true;
  const { ask, chat, lastAnswer } = await openTab(storage);
  expect(chat.isNotKept).toBe(false);
  await ask("One", text("Yes."), "end");
  await whenKept();
  expect(chat.isNotKept).toBe(true);
  expect(lastAnswer()).toMatchObject({ text: "Yes.", status: "finished" });
  storage.isFull = false;
  await ask("Two", text("Yes."), "end");
  await whenKept();
  expect(chat.isNotKept).toBe(false);
  expect(storage.storedMessages).toHaveLength(4);
});

test("an answer that is written is stored now and then, not with every piece", async () => {
  const storage = new FakeStorage();
  const { ask, give } = await openTab(storage);
  await ask("A shop");
  for (let count = 0; count < 100; count += 1) {
    give(text("word "));
    await vi.advanceTimersByTimeAsync(10);
  }
  expect(storage.writeCount).toBeGreaterThan(0);
  expect(storage.writeCount).toBeLessThanOrEqual(2);
});

test("a tab that does nothing shows the chat of the other one, and what that one applied", async () => {
  const storage = new FakeStorage();
  const here = await openTab(storage);
  const there = await openTab(storage);
  await here.ask("A shop", suggestion("a"), "end");
  await whenKept();
  expect(there.lastAnswer().suggestion?.state).toBe("open");
  await here.apply();
  await whenKept();
  expect(there.lastAnswer().suggestion).toMatchObject({
    state: "applied",
    undoProblem: assistantMessages.undoProblems.otherTab,
  });
  // Here it can still be undone.
  await there.ask("More", text("Yes."), "end");
  await whenKept();
  expect(here.chat.messages).toHaveLength(4);
  const [, applied] = here.chat.messages as AssistantAnswer[];
  expect(applied?.suggestion).toMatchObject({ state: "applied", undoProblem: null });
});

test("what another tab applied closes the review of it here, so it is not applied twice", async () => {
  const storage = new FakeStorage();
  const here = await openTab(storage);
  const there = await openTab(storage);
  await here.ask("A shop", suggestion("a"), "end");
  await whenKept();
  there.chat.viewChanges(there.lastAnswer().id);
  await here.apply();
  await whenKept();
  expect(there.lastAnswer().suggestion).toMatchObject({
    state: "applied",
    undoProblem: assistantMessages.undoProblems.otherTab,
  });
  there.chat.viewChanges(there.lastAnswer().id);
  await whenKept();
  expect(there.lastAnswer().suggestion?.state).toBe("applied");
});

test("AI-06.7 what an answer offers to arrange is there again after a reload", async () => {
  const storage = new FakeStorage();
  const layout = { tableIds: ["posts"], groupIds: [] };
  await (await openTab(storage)).ask("Organize it", { type: "layout", layout }, "end");
  await whenKept();
  expect((await openTab(storage)).lastAnswer()).toMatchObject({ status: "finished", layout });
});
