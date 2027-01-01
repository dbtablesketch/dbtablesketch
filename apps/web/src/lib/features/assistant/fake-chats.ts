// Made-up chats that show every state of the assistant's panel, for the design preview. Nobody is asked:
// host, model and answers are invented.
import { attackTexts } from "#lib/features/discussions/message-text/attack-texts.ts";
import { assistantMessages } from "#lib/i18n/assistant-messages.ts";
import type { AnswerFinding } from "#lib/server-api/assistant-client.ts";

import type {
  AssistantAnswer,
  AssistantProvider,
  AssistantSuggestion,
  ChatMessage,
  SuggestionCounts,
} from "./assistant-chat.ts";
import type { ChangeEffects } from "#lib/features/change-review/change-effects.ts";
import { findingCards } from "./finding-badges.ts";

export const fakeProvider: AssistantProvider = {
  host: "api.example.com",
  model: "example-model",
};

/** The provider that a person chose for a key of their own (AI-13.4). */
const fakeOwnProvider: AssistantProvider = {
  host: "models.example.net",
  model: "own-example-model",
  keyOwner: "own",
};

export type FakeChat = {
  messages: ChatMessage[];
  /** `fakeProvider` when it is left out. */
  provider?: AssistantProvider;
  draft?: string;
  consent?: "needed" | "provider_changed";
  problem?: string;
  messagesLeft?: number;
  limitEndsAt?: Date;
  closedReason?: string;
  unseenMessageCount?: number;
  isNotKept?: boolean;
};

const question: ChatMessage = {
  id: "question",
  author: "person",
  text: "People ask for wishlists. What do we need for them?",
};

/** What the preview's own changes do (`preview-change-operations.ts`), which View changes shows. */
export const fakeCounts: SuggestionCounts = {
  changes: [
    { kind: "table", mark: "added", count: 1 },
    { kind: "column", mark: "added", count: 1 },
    { kind: "relationship", mark: "added", count: 2 },
    { kind: "enum", mark: "added", count: 1 },
    { kind: "note", mark: "added", count: 1 },
    { kind: "column", mark: "changed", count: 2 },
    { kind: "relationship", mark: "changed", count: 1 },
    { kind: "enum", mark: "changed", count: 1 },
    { kind: "group", mark: "changed", count: 1 },
    { kind: "table", mark: "removed", count: 2 },
    { kind: "column", mark: "removed", count: 1 },
    { kind: "relationship", mark: "removed", count: 1 },
  ],
  layoutChangeCount: 1,
};

/** What they take away, and the issues that come and go with them. */
export const fakeEffects: ChangeEffects = {
  losses: [
    { kind: "table", count: 2, texts: ["user_profiles", "archived_orders"] },
    {
      kind: "column",
      count: 5,
      texts: [
        "users.phone",
        "user_profiles.user_id",
        "user_profiles.display_name",
        "user_profiles.avatar_url",
        "user_profiles.birthday",
      ],
    },
    {
      kind: "relationship",
      count: 1,
      texts: ["user_profiles.user_id to users.id"],
    },
  ],
  newIssues: {
    count: 2,
    texts: [
      "Warning: wishlists.user_id is a foreign key without an index",
      "Warning: wishlists.product_id is a foreign key without an index",
    ],
  },
  solvedIssues: { count: 1, texts: ["Warning: archived_orders has no primary key"] },
};

const wishlistText = `A wishlist belongs to one person and holds **products**, so it needs a table between \`users\` and \`products\`:

- \`wishlists\` with a foreign key to each of the two
- an enum that says whether somebody else may see it

I also made \`email\` longer and took out \`archived_orders\`, which nothing uses.`;

const wordsText = `\`orders\` has one row for each order, and \`order_items\` one for each product in it. This lists the orders of one person:

\`\`\`sql
SELECT orders.id, orders.status, orders.placed_at FROM orders WHERE orders.user_id = $1 ORDER BY orders.placed_at DESC;
\`\`\`

1. \`users\` has the person
2. \`shipments\` has where the order is now`;

/** What a made-up review of the online shop found, as the server sends it. */
export const fakeFindings: readonly AnswerFinding[] = [
  {
    title: "Orders are searched by date without an index",
    reason:
      "A list of the newest orders reads the whole table. It gets slower with every order, and a shop only gets more of them.",
    tableIds: ["orders"],
    unknownTables: [],
    operations: [
      {
        op: "index.add",
        table_id: "orders",
        index: {
          id: "orders_placed_at",
          name: "orders_placed_at",
          kind: "index",
          method: null,
          comment: "",
          // Two columns, since the preview keeps an index of one as a mark of its column, without its id.
          parts: [
            { column_id: "orders.placed_at", order: "asc" },
            { column_id: "orders.id", order: "asc" },
          ],
        },
      },
    ],
  },
  {
    title: "Prices can become too large for their column",
    reason:
      "The prices are whole numbers in cents that end at about 21 million. In some currencies a sofa costs more.",
    tableIds: ["products", "orders"],
    unknownTables: [],
    operations: [
      {
        op: "column.update",
        id: "products.price_cents",
        set: { type: { name: "bigint", params: [], array_dims: 0 } },
      },
    ],
  },
  {
    title: "Nothing says who changed a price",
    reason: "Somebody has to decide whether the shop needs a history of its prices.",
    tableIds: ["products"],
    unknownTables: [],
  },
  {
    title: "Invoices refer to a table that is not there",
    reason: "The totals of a month cannot be compared with what was paid.",
    tableIds: [],
    unknownTables: ["invoices"],
  },
  {
    title: "Coupons are never used",
    reason: "No order refers to a coupon, so nobody can tell which one was used.",
    tableIds: ["coupons"],
    unknownTables: [],
    changeProblem: "Table coupons already has a column named order_id",
  },
];

/** What puts each of them right, by its place. */
export const fakeFindingOperations = fakeFindings.map(({ operations }) => operations ?? []);

export const reviewText =
  "I looked at the whole schema and found five things, the most important first.";

const arrangeText = "The app can arrange the whole diagram by its relationships.";

const reviewQuestion: ChatMessage = {
  id: "question",
  author: "person",
  text: assistantMessages.quickActions.wholeMessages.review(0),
};

/** So many findings that the list has to stay readable. */
const manyFindings: readonly AnswerFinding[] = Array.from({ length: 30 }, (_, position) => {
  const finding = fakeFindings[position % fakeFindings.length]!;
  return { ...finding, title: `${position + 1}. ${finding.title}` };
});

function openSuggestion(changes: Partial<AssistantSuggestion> = {}): AssistantSuggestion {
  return {
    counts: fakeCounts,
    effects: fakeEffects,
    problem: null,
    viewProblem: null,
    state: "open",
    undoProblem: null,
    ...changes,
  };
}

function answer(changes: Partial<AssistantAnswer> = {}): AssistantAnswer {
  return {
    id: "answer",
    author: "assistant",
    text: wishlistText,
    status: "finished",
    addedTableCount: 0,
    suggestion: null,
    leftOutReasons: [],
    ...changes,
  };
}

const beginning = wishlistText.slice(0, wishlistText.indexOf("\n\nI also"));

const chats: Record<string, () => FakeChat> = {
  assistant: () => ({ messages: [question, answer({ suggestion: openSuggestion() })] }),
  "assistant-empty": () => ({ messages: [] }),
  // The quick actions as on a diagram without tables (`load-preview-assistant.ts`).
  "assistant-no-tables": () => ({ messages: [] }),
  "assistant-consent": () => ({ messages: [], consent: "needed" }),
  "assistant-provider-changed": () => ({
    messages: [question, answer({ suggestion: openSuggestion() })],
    draft: "Can a wishlist have a name?",
    consent: "provider_changed",
  }),
  "assistant-words": () => ({
    messages: [
      { ...question, text: "How do I list the orders of one person?" },
      answer({ text: wordsText }),
    ],
    messagesLeft: 3,
  }),
  // Whose key is used, above the messages (AI-13.4): one's own, or the instance's in its place.
  "assistant-own-key": () => ({
    messages: [question, answer({ text: wordsText })],
    provider: fakeOwnProvider,
  }),
  "assistant-server-key": () => ({
    messages: [question, answer({ text: wordsText })],
    provider: { ...fakeProvider, keyOwner: "instance" },
    messagesLeft: 3,
  }),
  "assistant-own-key-consent": () => ({
    messages: [],
    provider: fakeOwnProvider,
    consent: "needed",
  }),
  "assistant-own-key-refused": () => ({
    messages: [],
    provider: fakeOwnProvider,
    draft: question.text,
    problem: assistantMessages.ownKeyProblems.assistant_key_refused,
  }),
  "assistant-own-key-out-of-credit": () => ({
    messages: [],
    provider: fakeOwnProvider,
    draft: question.text,
    problem: assistantMessages.ownKeyProblems.assistant_out_of_credit,
  }),
  "assistant-writing": () => ({
    messages: [question, answer({ text: beginning.slice(0, 90), status: "writing" })],
  }),
  "assistant-counting": () => ({
    messages: [
      { ...question, text: "Make a schema for a whole hospital." },
      answer({ text: "I begin with patients and staff.", status: "writing", addedTableCount: 24 }),
    ],
  }),
  "assistant-left-out": () => ({
    messages: [
      question,
      answer({
        suggestion: openSuggestion(),
        leftOutReasons: ["The table wishlists has a column named product_id already."],
      }),
    ],
  }),
  "assistant-cut-off": () => ({
    messages: [
      question,
      answer({ text: beginning, status: "cut_off", suggestion: openSuggestion() }),
    ],
  }),
  "assistant-findings": () => ({
    messages: [reviewQuestion, answer({ text: reviewText, findings: findingCards(fakeFindings) })],
  }),
  "assistant-many-findings": () => ({
    messages: [reviewQuestion, answer({ text: reviewText, findings: findingCards(manyFindings) })],
  }),
  // What it offers to arrange: some tables with a group, and the whole diagram (AI-06.7).
  "assistant-arrange": () => ({
    messages: [
      { ...question, text: "Organize what belongs to a sale." },
      answer({
        text: "The orders stand far from what they refer to. These belong together.",
        layout: { tableIds: ["coupons"], groupIds: ["sales"] },
      }),
    ],
  }),
  "assistant-arrange-all": () => ({
    messages: [
      { ...question, text: "Organize the layout." },
      answer({ text: arrangeText, layout: { tableIds: [], groupIds: [] } }),
    ],
  }),
  // What the answer goes on from cannot be applied meanwhile, since the new one has it too.
  "assistant-continued": () => ({
    messages: [
      question,
      answer({
        text: beginning,
        status: "cut_off",
        suggestion: openSuggestion({ viewProblem: assistantMessages.isContinued }),
      }),
      { ...question, id: "continue", text: assistantMessages.continueAnswer },
      answer({ id: "second-answer", text: "", status: "writing", addedTableCount: 2 }),
    ],
  }),
  "assistant-does-not-fit": () => ({
    messages: [
      question,
      answer({
        suggestion: openSuggestion({
          problem: "Change 2 cannot be made: Table wishlists does not exist",
        }),
      }),
    ],
  }),
  "assistant-stopped": () => ({
    messages: [question, answer({ text: beginning.slice(0, 90), status: "stopped" })],
  }),
  "assistant-applied": () => ({
    messages: [
      question,
      answer({
        suggestion: openSuggestion({
          state: "applied",
          undoProblem: assistantMessages.undoProblems.historyGone,
        }),
      }),
    ],
  }),
  "assistant-undone": () => ({
    messages: [question, answer({ suggestion: openSuggestion({ state: "undone" }) })],
  }),
  // The provider failed after one part was complete, which stays (AI-11.4).
  "assistant-broke-off": () => ({
    messages: [
      question,
      answer({ text: beginning, status: "failed", suggestion: openSuggestion() }),
    ],
    draft: question.text,
    problem: assistantMessages.problems.assistant_unreachable,
  }),
  "assistant-limit": () => ({
    messages: [question, answer({ suggestion: openSuggestion() })],
    messagesLeft: 0,
    limitEndsAt: new Date("2026-12-31T00:00:00Z"),
  }),
  // The first question and its answer are too long ago for the next question (AI-09.4).
  "assistant-long-chat": () => ({
    messages: [
      question,
      answer(),
      { ...question, id: "later-question", text: "How do I list the orders of one person?" },
      answer({ id: "later-answer", text: wordsText }),
    ],
    unseenMessageCount: 2,
  }),
  "assistant-not-kept": () => ({
    messages: [question, answer({ suggestion: openSuggestion() })],
    isNotKept: true,
  }),
  "assistant-read-only": () => ({
    messages: [question, answer()],
    closedReason: assistantMessages.readOnly,
  }),
  "assistant-not-saved": () => ({ messages: [], closedReason: assistantMessages.notSaved }),
  // What somebody might get a model to write, and what they might write themselves (AI-01.8).
  "assistant-attacks": () => ({
    messages: attackTexts.flatMap((text, position): ChatMessage[] => [
      { id: `question-${position}`, author: "person", text },
      answer({ id: `answer-${position}`, text, leftOutReasons: [text] }),
    ]),
  }),
  // Each failure of the provider before any text: the message is back in the field.
  ...Object.fromEntries(
    Object.entries(assistantMessages.problems).map(([code, problem]) => [
      code.replaceAll("_", "-").replace(/^assistant-/, "assistant-failed-"),
      (): FakeChat => ({ messages: [], draft: question.text, problem }),
    ]),
  ),
};

/** The chat of a `?show=` value; null for one that is not about the assistant. */
export function fakeChat(viewName: string): FakeChat | null {
  return Object.hasOwn(chats, viewName) ? (chats[viewName]?.() ?? null) : null;
}

/** What the preview answers to a message, in the pieces it is written in. */
export const fakeAnswerPieces: readonly string[] = [
  "This is the design preview, ",
  "so no provider was asked. ",
  "On a server the answer stands here, ",
  "and a table it names, such as `orders`, ",
  "is shown on the canvas with a click.",
];
