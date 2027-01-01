// One chat with the assistant over a server that answers as each test says.
import type { Operation } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { answerCardMessages } from "#lib/i18n/answer-card-messages.ts";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type {
  AnswerEvent,
  AnswerFinding,
  AssistantQuestion,
} from "#lib/server-api/assistant-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";
import type { HistoryCause } from "#lib/state/core-session.svelte.ts";

import {
  AssistantChatState,
  problemText,
  type AnswerChanges,
  type AssistantChatPorts,
} from "./assistant-chat-state.svelte.ts";
import type { AppliedChanges, NextSteps, UndoHistory } from "./applied-suggestions.ts";
import type {
  AssistantAnswer,
  AssistantProvider,
  FindingCheck,
  ListedChanges,
  SuggestionCounts,
} from "./assistant-chat.ts";

const provider: AssistantProvider = { host: "api.example.com", model: "example-model" };
const counts: SuggestionCounts = {
  changes: [{ kind: "table", mark: "added", count: 1 }],
  layoutChangeCount: 0,
};
const openSuggestion = {
  counts,
  problem: null,
  viewProblem: null,
  state: "open",
  undoProblem: null,
};
const rename = (id: string): Operation => ({ op: "table.update", id, set: { name: `new ${id}` } });
const reviewMessage = { text: "Review this schema.", aboutTableIds: [], isReview: true };
const ended: AnswerEvent = { type: "ended", messagesLeft: null };
const text = (words: string): AnswerEvent => ({ type: "text", text: words });
const part = (id: string, addedTableCount = 1): AnswerEvent => ({
  type: "part",
  operations: [rename(id)],
  addedTableCount,
});
const suggestion = (...ids: string[]): AnswerEvent => ({
  type: "suggestion",
  operations: ids.map(rename),
  addedTableCount: ids.length,
});
const refusal = (code: string, more: { retryAfterSeconds?: number; fieldCode?: string } = {}) =>
  new AuthRequestError({
    code,
    message: "Not shown.",
    status: 409,
    retryAfterSeconds: more.retryAfterSeconds ?? null,
    fields: more.fieldCode
      ? { suggested_ops: { code: more.fieldCode, message: "Not shown." } }
      : {},
  });

const names = { a: "authors" };

/** The server's end of one question: the test sends its events, and ends it well or with a failure. */
class FakeAnswer {
  readonly #waiting: (AnswerEvent | Error | "end")[] = [];
  #wake = () => {};

  constructor(
    readonly question: AssistantQuestion,
    readonly signal: AbortSignal,
  ) {}

  async give(...given: (AnswerEvent | Error | "end")[]): Promise<void> {
    this.#waiting.push(...given);
    this.#wake();
    await settle();
  }

  async *events(): AsyncGenerator<AnswerEvent> {
    for (;;) {
      const next = this.#waiting.shift();
      if (next === undefined) {
        await new Promise<void>((resolve) => {
          this.#wake = resolve;
        });
      } else if (next === "end") {
        return;
      } else if (next instanceof Error) {
        throw next;
      } else {
        yield next;
      }
    }
  }
}

const settle = () => vi.advanceTimersByTimeAsync(0);

/** The undo history of an editor, whose steps the test makes. */
class FakeHistory implements UndoHistory {
  #listener: Parameters<UndoHistory["follow"]>[0] = () => {};
  #steps: NextSteps = { undoStep: null, redoStep: null };
  readonly undo = vi.fn(async (step: number) => this.set(step - 1, step, "turned"));
  nextSteps = () => this.#steps;
  follow(listener: Parameters<UndoHistory["follow"]>[0]) {
    this.#listener = listener;
    return () => (this.#listener = () => {});
  }
  set(undoStep: number | null, redoStep: number | null = null, cause: HistoryCause = "changed") {
    this.#steps = { undoStep, redoStep };
    this.#listener(this.#steps, cause);
  }
}

/** Keeps nothing; how a chat is kept is in `chat-keeping.svelte.test.ts`. */
const noChatPlace: AssistantChatPorts["chatPlace"] = {
  read: async () => null,
  write: async () => {},
  remove: async () => {},
  follow: () => () => {},
};

function openChat(changedPorts: Partial<AssistantChatPorts> = {}) {
  const answers: FakeAnswer[] = [];
  const reviewed: AnswerChanges[] = [];
  const history = new FakeHistory();
  const keepConsent = vi.fn();
  const chat = new AssistantChatState({
    provider,
    messagesLeft: null,
    readProvider: async () => provider,
    hasConsent: () => true,
    keepConsent,
    closedReason: () => null,
    whenStored: async () => 7,
    selectedTableIds: () => ["posts"],
    ask: (question, signal) => {
      const answer = new FakeAnswer(question, signal);
      answers.push(answer);
      return answer.events();
    },
    readNames: async () => () => ({ a: "authors" }),
    reviewChanges: async (changes) => {
      reviewed.push(changes);
      return { operations: changes.operations, counts };
    },
    checkFinding: async () => ({ state: "unfit", problem: "Not checked here." }),
    runChanges: async () => null,
    applyListed: async () => ({ problem: "Not applied here.", isOutdated: false }),
    followDiagram: () => () => {},
    showChanges: async () => null,
    arrange: async () => true,
    undoHistory: history,
    chatPlace: noChatPlace,
    ...changedPorts,
  });
  const send = async (words: string) => {
    chat.draft = words;
    chat.send();
    await settle();
    return answers.at(-1)!;
  };
  const lastAnswer = () => chat.messages.at(-1) as AssistantAnswer;
  return { chat, answers, history, reviewed, keepConsent, send, lastAnswer };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-30T22:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

test("AI-01.7 an answer is there while it is written, and is finished with its last event", async () => {
  const { chat, send, lastAnswer } = openChat();
  const answer = await send("What is missing?");
  expect(chat.draft).toBe("");
  expect(lastAnswer()).toMatchObject({ status: "writing", text: "" });
  await answer.give(text("An "));
  expect(lastAnswer()).toMatchObject({ status: "writing", text: "An " });
  await answer.give(text("index."), { type: "ended", messagesLeft: 4 }, "end");
  expect(lastAnswer()).toMatchObject({ status: "finished", text: "An index.", suggestion: null });
  expect(chat.messagesLeft).toBe(4);
  expect(chat.problem).toBeNull();
});

test("AI-06.1 a question waits for the editor's changes and has the revision with them", async () => {
  let tellStored: (revision: number | null) => void = () => {};
  const whenStored = () =>
    new Promise<number | null>((resolve) => {
      tellStored = resolve;
    });
  const { answers, chat, send } = openChat({ whenStored });
  await send("Explain it.");
  expect(answers).toHaveLength(0);
  tellStored(12);
  await settle();
  expect(answers[0]?.question).toEqual({
    providerHost: provider.host,
    keyOwner: "instance",
    revision: 12,
    messages: [{ author: "person", text: "Explain it." }],
    selectedTableIds: ["posts"],
    isReview: false,
    suggestedOperations: [],
  });
  chat.close();
});

test("AI-02.3 a message about certain tables names them whatever is selected later, also when asked again", async () => {
  let selectedTableIds = ["users", "orders"];
  const { answers, chat, send } = openChat({ selectedTableIds: () => selectedTableIds });
  chat.draft = "Half a sentence";
  chat.sendQuickMessage({
    text: "Explain the 2 selected tables.",
    aboutTableIds: ["users", "orders"],
    isReview: false,
  });
  selectedTableIds = ["posts"];
  await settle();
  expect(chat.draft).toBe("Half a sentence");
  expect(answers[0]?.question.selectedTableIds).toEqual(["users", "orders"]);
  expect(answers[0]?.question.messages).toEqual([
    { author: "person", text: "Explain the 2 selected tables." },
  ]);
  await answers[0]!.give(text("They are."), ended, "end");

  chat.askAgain();
  await settle();
  expect(answers[1]?.question.selectedTableIds).toEqual(["users", "orders"]);
  await answers[1]!.give(text("They are."), ended, "end");
  expect((await send("And this one?")).question.selectedTableIds).toEqual(["posts"]);
  chat.close();
});

test("AI-02.3 a message that came back into the field is still about its tables", async () => {
  const { answers, chat } = openChat();
  chat.sendQuickMessage({ text: "Explain this schema.", aboutTableIds: [], isReview: false });
  await settle();
  await answers[0]!.give(new Error("away"));
  expect(chat.draft).toBe("Explain this schema.");
  chat.send();
  await settle();
  expect(answers[1]?.question.selectedTableIds).toEqual([]);
  chat.close();
});

test("AI-04.1 a review says that it is one, also when asked again or sent from the field", async () => {
  const { answers, chat, send } = openChat();
  chat.sendQuickMessage(reviewMessage);
  await settle();
  expect(answers[0]?.question.isReview).toBe(true);
  // During an answer it waits in the field.
  chat.prepareQuickMessage({ ...reviewMessage, aboutTableIds: ["users"] });
  expect(chat.draft).toBe(reviewMessage.text);
  await answers[0]!.give(text("It is fine."), ended, "end");

  chat.askAgain();
  await settle();
  expect(answers[1]?.question.isReview).toBe(true);
  await answers[1]!.give(text("It is fine."), ended, "end");

  chat.send();
  await settle();
  expect(answers[2]?.question).toMatchObject({ isReview: true, selectedTableIds: ["users"] });
  await answers[2]!.give(new Error("away"));
  expect(chat.draft).toBe(reviewMessage.text);
  chat.send();
  await settle();
  expect(answers[3]?.question).toMatchObject({ isReview: true, selectedTableIds: ["users"] });
  await answers[3]!.give(text("It is fine."), ended, "end");

  expect((await send("And why?")).question.isReview).toBe(false);
  chat.close();
});

test("AI-02.1 a message that has to wait leaves what is typed in the field", () => {
  const { chat } = openChat();
  chat.draft = "Half a sentence";
  chat.prepareQuickMessage(reviewMessage);
  expect(chat.draft).toBe("Half a sentence");
  chat.close();
});

test("AI-02.2 without the consent a message of a quick action is not sent", async () => {
  const { answers, chat } = openChat({ hasConsent: () => false });
  chat.sendQuickMessage(reviewMessage);
  await settle();
  expect(answers).toHaveLength(0);
  expect(chat.messages).toEqual([]);
});

const noIndex: AnswerFinding = {
  title: "No index",
  reason: "Slow.",
  tableIds: ["posts", "users"],
  unknownTables: [],
  operations: [rename("a")],
};
const noOwner: AnswerFinding = {
  title: "No owner",
  reason: "Somebody has to decide.",
  tableIds: ["posts"],
  unknownTables: [],
};
const foundThings = (...findings: AnswerFinding[]): AnswerEvent => ({ type: "findings", findings });

const openCheck = { state: "open", listed: null } as const;
const listed = { reviewed: {}, changes: {} } as unknown as ListedChanges;
/** Waits for the checks of every finding, one after the other. */
const checksDone = () => vi.advanceTimersByTimeAsync(5);

test("AI-04.2 the findings of every message are cards of one list, whose changes are listed on demand", async () => {
  const checked: [AnswerChanges, boolean][] = [];
  const { chat, send, lastAnswer } = openChat({
    checkFinding: async (changes, isListed) => {
      checked.push([changes, isListed]);
      return isListed ? { state: "open", listed } : openCheck;
    },
  });
  const answer = await send("Review it.");
  await answer.give(foundThings(noIndex));
  await answer.give(foundThings(noOwner), ended, "end");
  expect(lastAnswer().findings).toMatchObject([
    { title: "No index", hasChange: true, isDismissed: false },
    { title: "No owner", hasChange: false, isDismissed: false },
  ]);
  // The core is asked for nothing before the panel is shown, and lists nothing before a card is open.
  expect(checked).toEqual([]);
  const place = { answerId: lastAnswer().id, position: 0 };
  const changes = { operations: [rename("a")], needsIds: false, names };
  const stopFollowing = chat.followFindings();
  await checksDone();
  expect(checked).toEqual([[changes, false]]);
  expect(chat.findingCheckOf(place)).toEqual(openCheck);
  const stopListing = chat.listFindingChanges(place);
  await checksDone();
  expect(checked.slice(1)).toEqual([[changes, true]]);
  expect(chat.findingCheckOf(place)).toEqual({ state: "open", listed });
  // Findings are no suggestion.
  expect(lastAnswer().suggestion).toBeNull();
  stopListing();
  stopFollowing();
  chat.close();
});

test("AI-04.4 a card is applied once, also with two clicks, and is done then", async () => {
  let isInDiagram = false;
  const applyListed = vi.fn<AssistantChatPorts["applyListed"]>(async () => {
    isInDiagram = true;
    return { undoStep: 3 };
  });
  const { chat, send, lastAnswer } = openChat({
    checkFinding: async () => (isInDiagram ? { state: "done" } : { state: "open", listed }),
    applyListed,
  });
  const answer = await send("Review it.");
  await answer.give(foundThings(noIndex), ended, "end");
  const place = { answerId: lastAnswer().id, position: 0 };
  // Nobody has seen its changes yet.
  expect(await chat.applyFinding(place)).toBeNull();
  expect(applyListed).not.toHaveBeenCalled();

  const stopListing = chat.listFindingChanges(place);
  await checksDone();
  expect(await Promise.all([chat.applyFinding(place), chat.applyFinding(place)])).toEqual([
    null,
    null,
  ]);
  expect(applyListed).toHaveBeenCalledExactlyOnceWith(listed);
  expect(chat.findingCheckOf(place)).toEqual({ state: "done" });
  expect(chat.tablesWithFindings).toEqual([]);
  await chat.applyFinding(place);
  expect(applyListed).toHaveBeenCalledOnce();
  stopListing();
  chat.close();
});

test("AI-04.4 when the diagram has changed nothing is applied, and the card lists the changes anew", async () => {
  let check: FindingCheck = { state: "open", listed };
  let applied: Awaited<ReturnType<AssistantChatPorts["applyListed"]>> = {
    problem: "Not the ones that were reviewed",
    isOutdated: true,
  };
  const { chat, send, lastAnswer } = openChat({
    checkFinding: async () => check,
    applyListed: async () => applied,
  });
  const answer = await send("Review it.");
  await answer.give(foundThings(noIndex), ended, "end");
  const place = { answerId: lastAnswer().id, position: 0 };
  chat.listFindingChanges(place);
  await checksDone();
  const listedNow = { ...listed };
  check = { state: "open", listed: listedNow };
  expect(await chat.applyFinding(place)).toBe(assistantMessages.findings.diagramChanged);
  expect(chat.findingCheckOf(place)).toEqual({ state: "open", listed: listedNow });
  applied = { problem: "The code has errors.", isOutdated: false };
  expect(await chat.applyFinding(place)).toBe("The code has errors.");
  // The card itself says why it does not fit.
  applied = { problem: "Gone", isOutdated: true };
  check = { state: "unfit", problem: "Gone" };
  expect(await chat.applyFinding(place)).toBeNull();
  chat.close();
});

test("AI-04.4 several findings are one review in the order of their cards, and none is shown when they clash", async () => {
  const shown: AnswerChanges[] = [];
  let closeReview = () => {};
  const { chat, send, lastAnswer } = openChat({
    showChanges: (changes) => {
      shown.push(changes);
      return new Promise((resolve) => {
        closeReview = () => resolve(null);
      });
    },
  });
  const answer = await send("Review it.");
  const otherName: AnswerFinding = {
    ...noIndex,
    title: "Another name",
    operations: [{ op: "table.update", id: "a", set: { name: "another" } }],
  };
  const second: AnswerFinding = { ...noIndex, title: "Second", operations: [rename("b")] };
  await answer.give(foundThings(noIndex, noOwner, second, otherName), ended, "end");
  const answerId = lastAnswer().id;

  const reviewing = chat.reviewFindings(answerId, [2, 0]);
  const again = chat.reviewFindings(answerId, [2, 0]);
  await vi.dynamicImportSettled();
  await settle();
  expect(await again).toBeNull();
  expect(shown).toMatchObject([{ operations: [rename("a"), rename("b")] }]);
  closeReview();
  expect(await reviewing).toBeNull();

  expect(await chat.reviewFindings(answerId, [0, 3])).toBe(
    answerCardMessages.findings.doNotGoTogether("No index", "Another name"),
  );
  // One without a change is no part of it.
  expect(await chat.reviewFindings(answerId, [1])).toBeNull();
  expect(shown).toHaveLength(1);
  chat.close();
});

test("AI-04.4 a review of findings closes when the person may not ask any more", async () => {
  const signals: AbortSignal[] = [];
  const { chat, send, lastAnswer } = openChat({
    showChanges: (_changes, signal) => {
      signals.push(signal);
      return new Promise((resolve) => signal.addEventListener("abort", () => resolve(null)));
    },
  });
  const answer = await send("Review it.");
  await answer.give(foundThings(noIndex), ended, "end");
  const reviewing = chat.reviewFindings(lastAnswer().id, [0]);
  await vi.dynamicImportSettled();
  await settle();
  chat.dropAnswer();
  expect(await reviewing).toBeNull();
  expect(signals.map(({ aborted }) => aborted)).toEqual([true]);
  chat.close();
});

test("AI-04.6 Dismiss takes a finding from the tables with a badge, and Show dismissed brings it back", async () => {
  const { chat, send, lastAnswer } = openChat();
  const answer = await send("Review it.");
  await answer.give(foundThings(noIndex, noOwner), ended, "end");
  const answerId = lastAnswer().id;
  const badges = () =>
    chat.tablesWithFindings.map(({ tableId, findingCount, first }) => [
      tableId,
      findingCount,
      first.position,
    ]);
  expect(badges()).toEqual([
    ["posts", 2, 0],
    ["users", 1, 0],
  ]);
  chat.dismissFinding({ answerId, position: 0 });
  expect(badges()).toEqual([["posts", 1, 1]]);
  chat.showDismissedFindings(answerId);
  expect(badges()).toHaveLength(2);
  chat.startNewChat();
  expect(badges()).toEqual([]);
  chat.close();
});

test("AI-06.1 without the editor's changes on the server nothing is asked", async () => {
  const { chat, answers, send } = openChat({ whenStored: async () => null });
  await send("Explain it.");
  expect(answers).toHaveLength(0);
  expect(chat.messages).toEqual([]);
  expect(chat.draft).toBe("Explain it.");
  expect(chat.problem).toBe(assistantMessages.refusals.changes_not_stored);
});

test("a question has the messages before it, and one is asked at a time", async () => {
  const { chat, answers, send } = openChat();
  const first = await send("One");
  await send("Two");
  expect(answers).toHaveLength(1);
  expect(chat.draft).toBe("Two");
  await first.give(text("Yes."), ended, "end");
  const second = await send("Two");
  expect(second.question.messages).toEqual([
    { author: "person", text: "One" },
    { author: "assistant", text: "Yes." },
    { author: "person", text: "Two" },
  ]);
});

test("AI-03.4 the tables are counted while the parts come, and all parts are one suggestion", async () => {
  const { chat, reviewed, send, lastAnswer } = openChat();
  const answer = await send("A shop");
  await answer.give(part("a", 20));
  expect(lastAnswer()).toMatchObject({ addedTableCount: 20, suggestion: null });
  await answer.give(part("b", 40));
  expect(lastAnswer().addedTableCount).toBe(40);
  expect(reviewed).toHaveLength(0);
  await answer.give(suggestion("a", "b"), ended, "end");
  expect(lastAnswer().suggestion).toEqual(openSuggestion);
  // The server gave the ids already.
  expect(reviewed).toEqual([{ operations: [rename("a"), rename("b")], needsIds: false, names }]);
  expect(chat.contentsOf(lastAnswer().id)?.changes?.operations).toHaveLength(2);
});

test("AI-03.3 what was left out is told, and changes that do not fit any more say why", async () => {
  const problem = "Change 1 cannot be made: Table authors does not exist";
  const { send, lastAnswer } = openChat({ reviewChanges: async () => ({ problem }) });
  const answer = await send("A shop");
  const leftOut: AnswerEvent = { type: "left_out", reasons: ["No such table."] };
  await answer.give(suggestion("a"), leftOut, ended, "end");
  expect(lastAnswer()).toMatchObject({
    status: "finished",
    leftOutReasons: ["No such table."],
    suggestion: { ...openSuggestion, counts: null, problem },
  });
});

test("AI-03.3 AI-03.6 an answer in words, or whose parts were all left out, offers nothing", async () => {
  const { reviewed, send, lastAnswer } = openChat();
  const inWords = await send("How do I list them?");
  await inWords.give(text("```sql\nDROP TABLE authors;\n```"), ended, "end");
  expect(lastAnswer().suggestion).toBeNull();
  const leftOut = await send("Add an index");
  await leftOut.give(text("I tried."), { type: "left_out", reasons: ["Too large."] }, ended, "end");
  expect(lastAnswer()).toMatchObject({ suggestion: null, leftOutReasons: ["Too large."] });
  expect(reviewed).toEqual([]);
});

/** A chat whose suggestion was asked for and is there, and whose review the test ends. */
async function openChatWithSuggestion(changedPorts: Partial<AssistantChatPorts> = {}) {
  const views: { signal: AbortSignal; end: (applied: AppliedChanges | null) => void }[] = [];
  const opened = openChat({
    showChanges: (_changes, signal) =>
      new Promise((end) => {
        views.push({ signal, end });
        signal.addEventListener("abort", () => end(null));
      }),
    ...changedPorts,
  });
  const answer = await opened.send("A shop");
  await answer.give(suggestion("a"), { type: "cut_off" }, ended, "end");
  const answerId = opened.lastAnswer().id;
  const answerWithId = () => opened.chat.messages.find(({ id }) => id === answerId);
  /** Applies it in its review, as the step with this number. */
  const apply = async (undoStep: number) => {
    opened.chat.viewChanges(answerId);
    opened.history.set(undoStep);
    views.at(-1)!.end({ counts, undoStep });
    await settle();
  };
  return {
    ...opened,
    views,
    answerId,
    apply,
    suggestionOfAnswer: () => (answerWithId() as AssistantAnswer | undefined)?.suggestion,
  };
}

test("AI-07.2 View changes opens one review, and what was not applied is counted again", async () => {
  const { chat, history, reviewed, views, answerId, lastAnswer } = await openChatWithSuggestion();
  chat.viewChanges(answerId);
  chat.viewChanges(answerId);
  expect(views).toHaveLength(1);
  expect(reviewed).toHaveLength(1);
  views[0]!.end(null);
  await settle();
  expect(reviewed).toHaveLength(2);
  expect(lastAnswer().suggestion).toEqual(openSuggestion);

  chat.viewChanges(answerId);
  const appliedCounts: SuggestionCounts = { changes: [], layoutChangeCount: 2 };
  history.set(1);
  views[1]!.end({ counts: appliedCounts, undoStep: 1 });
  await settle();
  expect(lastAnswer().suggestion).toMatchObject({ state: "applied", counts: appliedCounts });
  chat.viewChanges(answerId);
  expect(views).toHaveLength(2);
});

test("AI-07.2 the review closes when the person may not ask any more", async () => {
  const { chat, views, answerId, lastAnswer } = await openChatWithSuggestion();
  chat.viewChanges(answerId);
  chat.dropAnswer();
  expect(views[0]!.signal.aborted).toBe(true);
  await settle();
  expect(lastAnswer().suggestion?.state).toBe("open");
});

test("AI-07.3 what an answer goes on from cannot be viewed until the answer ended", async () => {
  const { chat, answers, views, answerId } = await openChatWithSuggestion();
  const cutAnswer = () => chat.messages.find(({ id }) => id === answerId) as AssistantAnswer;
  // Two quick clicks: the review is about to open.
  chat.viewChanges(answerId);
  chat.continueAnswer();
  expect(answers).toHaveLength(1);
  views[0]!.end(null);
  await settle();

  chat.continueAnswer();
  await settle();
  expect(cutAnswer().suggestion?.viewProblem).toBe(assistantMessages.isContinued);
  chat.viewChanges(answerId);
  expect(views).toHaveLength(1);
  await answers[1]!.give({ type: "failed", code: "assistant_busy" }, ended, "end");
  expect(cutAnswer().suggestion?.viewProblem).toBeNull();

  chat.continueAnswer();
  await settle();
  await answers[2]!.give(text("There is no more."), ended, "end");
  expect(cutAnswer().suggestion).toEqual(openSuggestion);
});

test("AI-07.3 Continue while the changes are still counted keeps them from being viewed too", async () => {
  let tellCounts = () => {};
  const { chat, answers, send, lastAnswer } = openChat({
    reviewChanges: ({ operations }) =>
      new Promise((resolve) => {
        tellCounts = () => resolve({ operations, counts });
      }),
  });
  const first = await send("A shop");
  await first.give(suggestion("a"), { type: "cut_off" }, ended, "end");
  const cutAnswer = lastAnswer();
  expect(cutAnswer.suggestion).toBeNull();
  chat.continueAnswer();
  await settle();
  expect(answers[1]!.question.suggestedOperations).toEqual([rename("a")]);
  tellCounts();
  await settle();
  expect(cutAnswer.suggestion?.viewProblem).toBe(assistantMessages.isContinued);
  await answers[1]!.give(suggestion("a", "b"), ended, "end");
  tellCounts();
  await settle();
  expect(cutAnswer.suggestion).toBeNull();
  expect(lastAnswer().suggestion?.viewProblem).toBeNull();
});

test("AI-07.4 the message says what the undo history says, whoever turned the step", async () => {
  const { apply, history, suggestionOfAnswer } = await openChatWithSuggestion();
  await apply(5);
  expect(suggestionOfAnswer()).toMatchObject({ state: "applied", undoProblem: null });
  history.set(6);
  expect(suggestionOfAnswer()).toMatchObject({
    state: "applied",
    undoProblem: assistantMessages.undoProblems.changedSince,
  });
  history.set(5, 6, "turned");
  expect(suggestionOfAnswer()?.undoProblem).toBeNull();
  history.set(4, 5, "turned");
  expect(suggestionOfAnswer()?.state).toBe("undone");
  history.set(5, 6, "turned");
  expect(suggestionOfAnswer()?.state).toBe("applied");
  history.set(4, 5, "turned");
  // A new step ends Redo, so the changes do not come back.
  history.set(7);
  history.set(8);
  expect(suggestionOfAnswer()?.state).toBe("undone");
});

test("AI-07.4 two clicks on Undo all take back one step, and only while it is the newest", async () => {
  const { answerId, apply, chat, history, suggestionOfAnswer } = await openChatWithSuggestion();
  await apply(5);
  await Promise.all([chat.undoChanges(answerId), chat.undoChanges(answerId)]);
  expect(history.undo).toHaveBeenCalledExactlyOnceWith(5);
  expect(suggestionOfAnswer()?.state).toBe("undone");
  await chat.undoChanges(answerId);
  expect(history.undo).toHaveBeenCalledTimes(1);
});

test("AI-07.4 what cannot be taken back stays applied and says why", async () => {
  const { refused, historyGone } = assistantMessages.undoProblems;
  const refusal = await openChatWithSuggestion();
  await refusal.apply(5);
  refusal.history.set(4, null, "turned");
  expect(refusal.suggestionOfAnswer()).toMatchObject({ state: "applied", undoProblem: refused });

  const reopened = await openChatWithSuggestion();
  await reopened.apply(5);
  reopened.history.set(null, null, "opened");
  // Another core counts from 1 again.
  reopened.history.set(5);
  expect(reopened.suggestionOfAnswer()).toMatchObject({
    state: "applied",
    undoProblem: historyGone,
  });
  await reopened.chat.undoChanges(reopened.answerId);
  expect(reopened.history.undo).not.toHaveBeenCalled();
});

test("AI-07.4 changes that the server refuses are offered again, and a refused undo leaves them applied", async () => {
  const applying = await openChatWithSuggestion();
  await applying.apply(5);
  applying.history.set(null);
  expect(applying.suggestionOfAnswer()?.state).toBe("open");

  const undoing = await openChatWithSuggestion();
  await undoing.apply(5);
  undoing.history.set(4, 5, "turned");
  undoing.history.set(4);
  expect(undoing.suggestionOfAnswer()).toMatchObject({
    state: "applied",
    undoProblem: assistantMessages.undoProblems.refused,
  });
});

test("AI-07.3 a Redo of what an answer went on from keeps the new answer from being applied too", async () => {
  const { apply, answers, chat, history, lastAnswer, suggestionOfAnswer } =
    await openChatWithSuggestion();
  await apply(5);
  history.set(4, 5, "turned");
  chat.continueAnswer();
  await settle();
  await answers[1]!.give(suggestion("a", "b"), ended, "end");
  expect(suggestionOfAnswer()).toMatchObject({
    state: "undone",
    viewProblem: assistantMessages.isInLaterAnswer,
  });
  expect(lastAnswer().suggestion?.viewProblem).toBeNull();
  history.set(5, null, "turned");
  expect(lastAnswer().suggestion?.viewProblem).toBe(assistantMessages.isAppliedInPart);
  history.set(4, 5, "turned");
  expect(lastAnswer().suggestion?.viewProblem).toBeNull();
});

test("AI-07.6 Ask again replaces the last answer by a new one to the same message", async () => {
  const { chat, answers, send, lastAnswer } = openChat();
  const first = await send("A shop");
  await first.give(text("Old"), suggestion("a"), ended, "end");
  const oldId = lastAnswer().id;
  chat.draft = "Next";
  chat.askAgain();
  chat.askAgain();
  await settle();
  expect(answers).toHaveLength(2);
  expect(answers[1]!.question.messages).toEqual([{ author: "person", text: "A shop" }]);
  await answers[1]!.give(text("New"), ended, "end");
  expect(chat.messages).toHaveLength(2);
  expect(lastAnswer()).toMatchObject({ text: "New", status: "finished", suggestion: null });
  expect(chat.contentsOf(oldId)).toBeNull();
  expect(chat.draft).toBe("Next");
});

test("AI-07.6 Ask again waits while the changes are applied or their review is open", async () => {
  const { apply, answerId, answers, chat, history, views } = await openChatWithSuggestion();
  chat.viewChanges(answerId);
  chat.askAgain();
  views[0]!.end(null);
  await settle();
  await apply(5);
  chat.askAgain();
  await settle();
  expect(answers).toHaveLength(1);
  history.set(4, 5, "turned");
  chat.askAgain();
  await settle();
  expect(answers).toHaveLength(2);
});

test("AI-07.6 when nothing of the new answer comes the old one is there again", async () => {
  const { chat, answers, answerId, suggestionOfAnswer } = await openChatWithSuggestion();
  chat.askAgain();
  await settle();
  await answers[1]!.give({ type: "failed", code: "assistant_busy" }, ended, "end");
  expect(chat.messages.map(({ id }) => id)).toContain(answerId);
  expect(chat.messages).toHaveLength(2);
  expect(suggestionOfAnswer()).toEqual(openSuggestion);
  expect(chat.problem).toBe(assistantMessages.problems.assistant_busy);
  expect(chat.draft).toBe("");

  chat.askAgain();
  await settle();
  chat.stop();
  await settle();
  expect(chat.messages.at(-1)?.id).toBe(answerId);
});

test("AI-07.6 asking again for the rest sends the changes so far once more, and gives them back", async () => {
  const { chat, answers, lastAnswer, suggestionOfAnswer } = await openChatWithSuggestion();
  chat.continueAnswer();
  await settle();
  await answers[1]!.give(suggestion("a", "b"), ended, "end");
  expect(suggestionOfAnswer()).toBeNull();
  chat.askAgain();
  await settle();
  expect(answers[2]!.question.suggestedOperations).toEqual([rename("a")]);
  expect(answers[2]!.question.messages.at(-1)?.text).toBe(assistantMessages.continueAnswer);
  expect(suggestionOfAnswer()?.viewProblem).toBe(assistantMessages.isContinued);
  // It has no more changes, so those from before are offered again.
  await answers[2]!.give(text("That was all."), ended, "end");
  expect(lastAnswer().suggestion).toBeNull();
  expect(suggestionOfAnswer()).toEqual(openSuggestion);
});

test("AI-07.1 the panel counts again when it is shown, but not what was applied", async () => {
  let layoutChangeCount = 0;
  const { chat, history, views, answerId, lastAnswer } = await openChatWithSuggestion({
    reviewChanges: async ({ operations }) => ({
      operations,
      counts: { changes: [], layoutChangeCount },
    }),
  });
  layoutChangeCount = 3;
  await chat.countAgain();
  expect(lastAnswer().suggestion?.counts).toEqual({ changes: [], layoutChangeCount: 3 });
  chat.viewChanges(answerId);
  history.set(1);
  views[0]!.end({ counts, undoStep: 1 });
  await settle();
  await chat.countAgain();
  expect(lastAnswer().suggestion).toMatchObject({ state: "applied", counts });
});

test("AI-03.5 Continue sends the changes so far, and their place is taken by the new suggestion", async () => {
  const { chat, send, lastAnswer, answers } = openChat();
  const first = await send("A shop");
  await first.give(text("First half"), suggestion("a"), { type: "cut_off" }, ended, "end");
  const cutAnswerId = lastAnswer().id;
  expect(lastAnswer().status).toBe("cut_off");

  chat.continueAnswer();
  await settle();
  const second = answers[1]!;
  expect(second.question.suggestedOperations).toEqual([rename("a")]);
  expect(second.question.messages.at(-1)).toEqual({ author: "person", text: "Continue" });
  await second.give(part("b", 2));
  const cutAnswer = () => chat.messages.find(({ id }) => id === cutAnswerId) as AssistantAnswer;
  expect(cutAnswer().suggestion).not.toBeNull();
  await second.give(suggestion("a", "b"), ended, "end");
  expect(cutAnswer().suggestion).toBeNull();
  expect(lastAnswer().suggestion).not.toBeNull();
});

test("AI-03.5 an answer that is cut off again goes on again, and only the last one offers the changes", async () => {
  const { chat, answers, send, lastAnswer } = openChat();
  const first = await send("A hospital");
  await first.give(suggestion("a"), { type: "cut_off" }, ended, "end");
  chat.continueAnswer();
  await settle();
  await answers[1]!.give(part("b", 2), suggestion("a", "b"), { type: "cut_off" }, ended, "end");
  expect(lastAnswer().status).toBe("cut_off");
  chat.continueAnswer();
  await settle();
  expect(answers[2]!.question.suggestedOperations).toEqual(["a", "b"].map(rename));
  await answers[2]!.give(part("c", 3), suggestion("a", "b", "c"), ended, "end");
  expect(lastAnswer().status).toBe("finished");
  const offered = chat.messages.filter(
    (message) => message.author === "assistant" && message.suggestion !== null,
  );
  expect(offered).toEqual([lastAnswer()]);
  expect(chat.contentsOf(lastAnswer().id)?.changes?.operations).toEqual(
    ["a", "b", "c"].map(rename),
  );
});

test("AI-03.5 a Continue that fails leaves the cut answer with its changes, and the field as it was", async () => {
  const { chat, send, lastAnswer, answers } = openChat();
  const first = await send("A shop");
  await first.give(suggestion("a"), { type: "cut_off" }, ended, "end");
  chat.draft = "And then?";
  chat.continueAnswer();
  await settle();
  await answers[1]!.give(refusal("invalid_fields", { fieldCode: "suggestion_does_not_fit" }));
  expect(lastAnswer()).toMatchObject({ status: "cut_off", suggestion: { state: "open" } });
  expect(chat.messages).toHaveLength(2);
  expect(chat.draft).toBe("And then?");
  expect(chat.problem).toBe(assistantMessages.refusals.suggestion_does_not_fit);
});

test("AI-07.5 Stop keeps the text, offers the whole parts and drops what still comes", async () => {
  const { chat, reviewed, send, lastAnswer } = openChat();
  const answer = await send("A shop");
  await answer.give(text("I begin"), part("a"), part("b", 2));
  chat.stop();
  expect(answer.signal.aborted).toBe(true);
  expect(lastAnswer()).toMatchObject({ status: "stopped", text: "I begin" });
  await answer.give(text(" with more"), suggestion("c"), ended, "end");
  expect(lastAnswer()).toMatchObject({ status: "stopped", text: "I begin" });
  // Nobody gave what these make its ids.
  expect(reviewed).toEqual([{ operations: [rename("a"), rename("b")], needsIds: true, names }]);
  expect(lastAnswer().suggestion).toEqual(openSuggestion);
  expect(chat.contentsOf(lastAnswer().id)?.changes?.needsIds).toBe(false);
  expect(chat.draft).toBe("");
  expect(chat.problem).toBeNull();
});

test("AI-07.5 Stop after Continue offers the changes from before with the new parts", async () => {
  const { chat, reviewed, send, answers } = openChat();
  const first = await send("A shop");
  await first.give(suggestion("a"), { type: "cut_off" }, ended, "end");
  chat.continueAnswer();
  await settle();
  await answers[1]!.give(part("b", 2));
  chat.stop();
  await settle();
  expect(reviewed.at(-1)).toEqual({
    operations: [rename("a"), rename("b")],
    needsIds: true,
    names,
  });
});

test("AI-07.5 Stop before the question went out asks nothing", async () => {
  let tellStored: (revision: number | null) => void = () => {};
  const whenStored = () =>
    new Promise<number | null>((resolve) => {
      tellStored = resolve;
    });
  const { chat, answers, send, lastAnswer } = openChat({ whenStored });
  await send("A shop");
  chat.stop();
  tellStored(7);
  await vi.advanceTimersByTimeAsync(5000);
  expect(answers).toHaveLength(0);
  expect(lastAnswer().status).toBe("stopped");
});

test("AI-07.5 a question right after Stop waits until the server has noticed, and goes out once", async () => {
  const { chat, answers, send, lastAnswer } = openChat();
  await send("One");
  chat.stop();
  await send("Two");
  expect(lastAnswer().status).toBe("writing");
  await vi.advanceTimersByTimeAsync(900);
  expect(answers).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(100);
  expect(answers).toHaveLength(2);
  await answers[1]!.give(refusal("assistant_answering"));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(answers).toHaveLength(2);
  expect(chat.draft).toBe("Two");
  expect(chat.problem).toBe(assistantMessages.refusals.assistant_answering);
});

test("AI-11.4 a failure before any text puts the message back, before what was typed since", async () => {
  const { chat, answers, send } = openChat();
  const answer = await send("A shop");
  chat.draft = "With invoices";
  await answer.give({ type: "failed", code: "assistant_busy" }, ended, "end");
  expect(chat.messages).toEqual([]);
  expect(chat.draft).toBe("A shop\n\nWith invoices");
  expect(chat.problem).toBe(assistantMessages.problems.assistant_busy);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(answers).toHaveLength(1);
  chat.send();
  await settle();
  expect(chat.problem).toBeNull();
  expect(answers).toHaveLength(2);
});

test("AI-11.4 complete parts stay after a failure and after a lost connection", async () => {
  const { chat, reviewed, send, lastAnswer } = openChat();
  const failing = await send("A shop");
  await failing.give(
    text("I begin"),
    part("a"),
    suggestion("a"),
    { type: "failed", code: "assistant_unreachable" },
    ended,
    "end",
  );
  expect(lastAnswer()).toMatchObject({
    status: "failed",
    text: "I begin",
    suggestion: { state: "open" },
  });
  expect(chat.draft).toBe("A shop");

  const broken = await send("A shop");
  await broken.give(part("b"), refusal("answer_broke_off"));
  expect(lastAnswer()).toMatchObject({ status: "failed", suggestion: { state: "open" } });
  expect(reviewed.at(-1)).toEqual({ operations: [rename("b")], needsIds: true, names });
  expect(chat.problem).toBe(assistantMessages.refusals.answer_broke_off);
});

test("AI-11.4 who lost their level gets no changes of the parts that came", async () => {
  const { chat, reviewed, send, lastAnswer } = openChat();
  const answer = await send("A shop");
  await answer.give(
    text("I begin"),
    part("a"),
    { type: "failed", code: "forbidden" },
    ended,
    "end",
  );
  expect(lastAnswer()).toMatchObject({ status: "failed", suggestion: null });
  expect(reviewed).toEqual([]);
  expect(chat.problem).toBe(assistantMessages.refusals.forbidden);
});

test("AI-03.4 a part with 200,000 operations is taken as any other", async () => {
  const { chat, reviewed, send } = openChat();
  const answer = await send("A schema for a whole hospital");
  const operation = rename("a");
  const operations = Array.from({ length: 200_000 }, () => operation);
  await answer.give({ type: "part", operations, addedTableCount: 0 });
  expect(chat.messages.at(-1)).toMatchObject({ status: "writing" });
  chat.stop();
  await settle();
  expect(reviewed[0]?.operations).toHaveLength(200_000);
});

test("AI-01.5 an answer that is dropped ends here and at the server, and offers nothing", async () => {
  const { chat, reviewed, send, lastAnswer } = openChat();
  const answer = await send("A shop");
  await answer.give(text("I begin"), part("a"), suggestion("a"));
  chat.dropAnswer();
  await settle();
  expect(answer.signal.aborted).toBe(true);
  expect(lastAnswer()).toMatchObject({ text: "I begin", status: "failed", suggestion: null });
  expect(chat.contentsOf(lastAnswer().id)?.changes).toBeNull();
  expect(reviewed).toEqual([]);
  // Nothing runs any more, so the next question can be asked.
  chat.dropAnswer();
  expect(chat.messages).toHaveLength(2);
});

test("AI-01.6 nothing is sent before the person agrees, and a changed provider asks again", async () => {
  const newProvider = { host: "models.example.com", model: "other-model" };
  const { chat, answers, keepConsent, send } = openChat({
    hasConsent: () => false,
    readProvider: async () => newProvider,
  });
  await send("A shop");
  expect(chat.consent).toBe("needed");
  expect(answers).toHaveLength(0);
  chat.giveConsent();
  expect(keepConsent).toHaveBeenLastCalledWith(provider);

  const answer = await send("A shop");
  await answer.give(refusal("provider_changed"));
  expect(chat.consent).toBe("provider_changed");
  expect(chat.provider).toEqual(newProvider);
  expect(chat.draft).toBe("A shop");
  expect(chat.problem).toBeNull();
  chat.send();
  await settle();
  expect(answers).toHaveLength(1);
  chat.giveConsent();
  expect(keepConsent).toHaveBeenLastCalledWith(newProvider);
  expect((await send("A shop")).question.providerHost).toBe(newProvider.host);
});

test("AI-13.4 another's key at the same host asks again, and what was left of the instance's messages is gone", async () => {
  const ownProvider: AssistantProvider = { ...provider, keyOwner: "own" };
  const { chat, answers, keepConsent, send } = openChat({
    provider: { ...provider, keyOwner: "instance" },
    messagesLeft: 3,
    readProvider: async () => ownProvider,
  });
  const answer = await send("A shop");
  expect(answer.question.keyOwner).toBe("instance");
  await answer.give(refusal("provider_changed"));
  expect(chat.consent).toBe("provider_changed");
  expect(chat.messagesLeft).toBeNull();
  chat.send();
  await settle();
  expect(answers).toHaveLength(1);
  chat.giveConsent();
  expect(keepConsent).toHaveBeenLastCalledWith(ownProvider);
  expect((await send("A shop")).question.keyOwner).toBe("own");
});

test("AI-13.4 what fails with one's own key says so to the person, and is not asked again", async () => {
  const { chat, answers, send } = openChat({ provider: { ...provider, keyOwner: "own" } });
  for (const code of ["assistant_key_refused", "assistant_out_of_credit", "not_found"] as const) {
    const answer = await send("A shop");
    await answer.give(refusal(code));
    expect(chat.problem).toBe(assistantMessages.ownKeyProblems[code]);
    chat.draft = "";
  }
  expect(answers).toHaveLength(3);
  expect(chat.consent).toBe("given");
});

test("AI-01.6 no agreement is asked for while the new host is not known", async () => {
  const { chat, send } = openChat({ readProvider: async () => null });
  const answer = await send("A shop");
  await answer.give(refusal("provider_changed"));
  expect(chat.consent).toBe("given");
  expect(chat.problem).toBe(assistantMessages.refusals.not_found);
});

test("AI-11.6 without a message left nothing is sent until the day ends", async () => {
  const { chat, answers, send } = openChat();
  const answer = await send("A shop");
  await answer.give(refusal("assistant_limit_reached", { retryAfterSeconds: 7200 }));
  expect(chat.messagesLeft).toBe(0);
  expect(chat.limitEndsAt).toEqual(new Date("2026-12-31T00:00:00Z"));
  expect(chat.draft).toBe("A shop");
  expect(chat.problem).toBeNull();
  chat.send();
  await settle();
  expect(answers).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(7_200_000);
  expect(chat.messagesLeft).toBeNull();
  expect(chat.limitEndsAt).toBeNull();
  await send("A shop");
  expect(answers).toHaveLength(2);
});

test("AI-06.7 an answer offers to arrange what it named last, and nothing is arranged before the click", async () => {
  const arrange = vi.fn<AssistantChatPorts["arrange"]>(async () => true);
  const { chat, send, lastAnswer } = openChat({ arrange });
  const answer = await send("Organize the layout.");
  await answer.give({ type: "layout", layout: { tableIds: [], groupIds: [] } });
  const layout = { tableIds: ["posts"], groupIds: ["writing"] };
  await answer.give({ type: "layout", layout }, ended, "end");
  expect(lastAnswer()).toMatchObject({ status: "finished", layout });
  expect(arrange).not.toHaveBeenCalled();

  const objects = { ids: ["posts", "writing"] };
  expect(await chat.arrangeTables(objects)).toBe("arranged");
  expect(arrange).toHaveBeenCalledExactlyOnceWith(objects, "Tables arranged");
  arrange.mockResolvedValueOnce(false);
  expect(await chat.arrangeTables("all")).toBe("nothing_moves");
  arrange.mockRejectedValueOnce(new Error("Not editable"));
  expect(await chat.arrangeTables("all")).toBe("failed");
});

test("AI-11.6 what is left today is known before the first question, also that nothing is", async () => {
  expect(openChat({ messagesLeft: 3 }).chat.messagesLeft).toBe(3);
  const { chat, answers, send } = openChat({ messagesLeft: 0 });
  expect(chat.messagesLeft).toBe(0);
  expect(chat.limitEndsAt).toEqual(new Date("2026-12-31T00:00:00Z"));
  chat.draft = "A shop";
  chat.send();
  await settle();
  expect(answers).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(7_200_000);
  await send("A shop");
  expect(answers).toHaveLength(1);
});

test("AI-01.5 a diagram that nothing can be asked about sends nothing", async () => {
  const { chat, answers, send } = openChat({ closedReason: () => assistantMessages.notSaved });
  await send("A shop");
  expect(chat.closedReason).toBe(assistantMessages.notSaved);
  expect(answers).toHaveLength(0);
});

test("AI-11.3 every code has a sentence of its own, and an unknown one has one too", () => {
  const codes = [
    "assistant_key_refused",
    "assistant_out_of_credit",
    "assistant_busy",
    "assistant_model_missing",
    "assistant_request_refused",
    "assistant_declined",
    "assistant_timeout",
    "assistant_unreachable",
    "unauthenticated",
    "forbidden",
    "not_found",
    "body_too_large",
    "assistant_answering",
    "busy",
    "revision_conflict",
    "suggestion_does_not_fit",
    "message_too_long",
    "internal",
    "unreachable",
    "answer_broke_off",
  ];
  const sentences = codes.map((code) => problemText(code));
  expect(new Set(sentences).size).toBe(codes.length);
  expect(sentences).not.toContain(assistantMessages.unknownProblem);
  expect(problemText("of_a_newer_server")).toBe(assistantMessages.unknownProblem);
  expect(problemText("toString")).toBe(assistantMessages.unknownProblem);
});
