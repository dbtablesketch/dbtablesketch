// The words of the assistant's panel (AI-01, AI-03, AI-07, AI-11), loaded with it only.
import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";
import type { ChangedKind, SuggestionCounts } from "#lib/features/assistant/assistant-chat.ts";

const kindNames: Record<ChangedKind, [one: string, several: string]> = {
  schema: ["schema", "schemas"],
  table: ["table", "tables"],
  column: ["column", "columns"],
  index: ["index", "indexes"],
  check: ["check", "checks"],
  relationship: ["relationship", "relationships"],
  enum: ["enum", "enums"],
  group: ["group", "groups"],
  note: ["note", "notes"],
};
const markOrder: readonly ChangeMark[] = ["added", "changed", "removed"];

const counted = (count: number, [one, several]: [string, string]) =>
  `${count.toLocaleString("en")} ${count === 1 ? one : several}`;

const schemaOrSelected = (selectedCount: number) =>
  selectedCount === 0
    ? "this schema"
    : selectedCount === 1
      ? "the selected table"
      : `the ${selectedCount.toLocaleString("en")} selected tables`;

export const assistantMessages = {
  panel: "Assistant",
  chat: "Chat with the assistant",
  you: "You",
  assistant: "Assistant",
  emptyHeading: "Ask about this diagram",
  emptyText:
    "Ask a question, or say what to add or change. You see every change before it is applied.",

  consent: {
    heading: (host: string) => `Your messages go to ${host}`,
    changedHeading: (host: string) => `Your messages now go to ${host}`,
    provider: (model: string) => `The admin of this instance chose it, with the model ${model}.`,
    sentHeading: "Each message sends:",
    sent: [
      "the messages of this chat, yours and the assistant's",
      "the diagram's name, description and database",
      "its tables, relationships, enums, groups and notes, with their comments",
      "which tables you have selected",
      "the changes suggested so far, when you continue an answer",
    ] as readonly string[],
    agree: "Continue",
    /** Under a quick action that waits for Continue (AI-02.2). */
    alsoSends: (message: string) => `Continue also sends your message: ${message}`,
  },

  /** What the quick actions send, or begin in the field (AI-02.1). They are the person's messages. */
  quickActions: {
    beginnings: { generate: "Make a schema for ", add: "Add tables for " },
    wholeMessages: {
      review: (selectedCount: number) =>
        `Review ${schemaOrSelected(selectedCount)}. What is wrong, missing or risky?`,
      explain: (selectedCount: number) =>
        `Explain ${schemaOrSelected(selectedCount)}. ${
          selectedCount > 1
            ? "What are they for, and how do they fit into the rest?"
            : "What is it for, and how does it fit together?"
        }`,
    },
  },

  field: "Message",
  fieldHint: "Enter sends, Shift+Enter starts a new line.",
  send: "Send",
  stop: "Stop",
  tryAgain: "Try again",
  characterCount: (count: number, longest: number) =>
    `${count.toLocaleString("en")} of ${longest.toLocaleString("en")} characters`,
  provider: (host: string, model: string) => `${model} at ${host}`,
  messagesLeft: (count: number) => `${counted(count, ["message", "messages"])} left today`,
  limitReached: (endsAt: Date | null) =>
    endsAt === null
      ? "You have no messages left today."
      : `You have no messages left today. You can ask again at ${new Intl.DateTimeFormat("en", {
          timeStyle: "short",
        }).format(endsAt)}.`,

  writing: "Writing...",
  tablesSoFar: (count: number) => `${counted(count, kindNames.table)} so far`,
  stopped: "You stopped this answer.",
  cutOff: "The answer was cut off.",
  continueAnswer: "Continue",
  brokeOff: "This answer is not complete.",
  leftOut: "Part of this answer did not fit your diagram and was left out.",
  copyCode: "Copy",
  codeCopy: {
    copied: "Code copied",
    notCopied: "The code was not copied",
    copyByHand: "Select it and copy it by hand.",
  },
  showOnCanvas: "Show on canvas",

  /** What a review found, a card each (AI-04.2). */
  findings: {
    heading: (count: number) => counted(count, ["finding", "findings"]),
    tables: "Tables",
    changes: "What it changes",
    loadingChanges: "Working out the changes...",
    showMoreChanges: (count: number) => `Show ${count.toLocaleString("en")} more`,
    noChange: "There is no change to apply for this one.",
    unknownTables: (names: readonly string[]) =>
      `This cannot be applied: the diagram has no table ${names.join(", ")}.`,
    changeDoesNotRun: "The change for this does not fit your diagram:",
    notRead: "The changes could not be shown. Close this finding and open it to try again.",
    apply: "Apply",
    applyTitle: (title: string) => `Apply: ${title}`,
    /** While Apply is off: nobody applies what they did not see. */
    showAllToApply:
      "Show all of the changes to apply them here, or select this finding and use Review selected.",
    notApplied: "The changes could not be applied. Try again.",
    diagramChanged:
      "Nothing was applied, because the diagram has changed. This is what the finding changes now.",
    /** Beside the title. */
    done: "Done",
    isDone: "Your diagram has this change already.",
    unfit: "Does not fit",
    select: (title: string) => `Select: ${title}`,
    reviewSelected: "Review selected",
    selectFirst: "Select the findings to review together first.",
    notReviewed: "The changes could not be shown. Try again.",
    doNotGoTogether: (first: string, second: string) =>
      `"${first}" and "${second}" do not go together. Nothing was applied. Select only one of them.`,
    doesNotGoWithOthers: (title: string) =>
      `"${title}" does not go together with the others you selected. Nothing was applied.`,
    doesNotFitAlone: (title: string, reason: string) =>
      `"${title}" does not fit your diagram any more. ${reason}`,
    dismiss: "Dismiss",
    dismissTitle: (title: string) => `Dismiss: ${title}`,
    showDismissed: (count: number) => `Show ${count.toLocaleString("en")} dismissed`,
  },

  /** The card that arranges tables, for the whole diagram or for some of it (AI-06.7). */
  arranging: {
    title: "Arrange tables",
    all: "Every table moves to a tidy layout by its relationships, groups stay together, and every line goes back to its automatic route. Locked tables stay where they are.",
    some: "These tables move to a tidy layout by their relationships, and their lines go back to their automatic route. Everything else stays where it is, and so do locked tables.",
    names: "What is arranged",
    group: (name: string) => `Group ${name}`,
    showMore: (count: number) => `Show ${count.toLocaleString("en")} more`,
    areGone: "The diagram does not have these tables any more.",
    run: "Arrange",
    runTitle: "Arrange tables",
    outcomes: {
      arranged: "The tables are arranged. Undo puts them back.",
      nothing_moves: "Nothing was moved, because locked tables stay where they are.",
      failed: "The tables could not be arranged. Try again.",
    },
    /** The undo step's name. */
    undoLabel: "Tables arranged",
  },

  /** What a suggestion does in one line, such as "3 tables added, 1 column changed, 2 layout changes". */
  counts: ({ changes, layoutChangeCount }: SuggestionCounts): string =>
    [
      ...markOrder.flatMap((mark) =>
        changes
          .filter((change) => change.mark === mark && change.count > 0)
          .map(({ kind, count }) => `${counted(count, kindNames[kind])} ${mark}`),
      ),
      ...(layoutChangeCount > 0
        ? [counted(layoutChangeCount, ["layout change", "layout changes"])]
        : []),
    ].join(", ") || "Nothing to change: the diagram has all of this already.",
  /** When the core gave no answer at all. */
  notCounted: "The changes could not be counted. Open them to try again.",
  viewChanges: "View changes",
  /** Above the issues that a suggestion would add, and those it would solve (AI-05.3). */
  newIssues: (count: number) => `Adds ${counted(count, ["issue", "issues"])}`,
  solvedIssues: (count: number) => `Solves ${counted(count, ["issue", "issues"])}`,
  isContinued: "The answer is being continued, and these changes will be part of it.",
  isInLaterAnswer: "The answer that goes on from this one has these changes too.",
  /** Of a large chat only the newest changes are stored. */
  isNotStored: "These changes were too large to keep in this browser. Ask for them again.",
  isAppliedInPart: "You applied some of these changes already. Undo those first.",
  /** Above the review of changes. */
  reviewTitle: "Changes the assistant suggests",
  /** The undo step's name (AI-07.4). */
  undoLabel: "Apply the assistant's changes",
  undoAll: "Undo all",
  applied: "Applied",
  undone: "Undone",
  /** Replaces the last answer by a new one (AI-07.6). */
  askAgain: "Ask again",
  undoBeforeAskingAgain: "Undo the changes before you ask again.",
  undoProblems: {
    changedSince: "You made other changes since. Undo those first.",
    historyGone: "The undo history ended when the diagram was opened again.",
    otherTab: "You applied these in another tab, and only that tab can undo them as a whole.",
    refused: "Somebody else has changed some of this since, so it cannot be undone as a whole.",
  },

  /** What a screen reader hears: that an answer began and how it ended, not its words (AI-01.7). */
  announcements: {
    writing: "The assistant is answering.",
    finished: "The answer is finished.",
    stopped: "The answer was stopped.",
    cut_off: "The answer was cut off.",
    failed: "The answer failed.",
  },

  newChat: "New chat",
  newChatHint: "Deletes this chat. /new in the message field does the same.",
  newChatStarted: "A new chat began.",
  /** Between the messages that a question no longer has and those it has (AI-09.4). */
  noLongerSeen: "The assistant no longer sees the messages above.",
  notKept:
    "This browser cannot store the chat, since its storage is full or not allowed. The chat is gone once you close this tab.",

  notSaved: "Save the diagram to use the assistant.",
  readOnly: "You can no longer change this diagram, so you cannot ask the assistant about it.",

  /** What to do and who can, by the server's code (AI-11.3). */
  problems: {
    assistant_key_refused:
      "The assistant's provider refused the key of this instance. Tell the admin of this instance.",
    assistant_out_of_credit:
      "The assistant's account at its provider is out of credit or at its limit. Tell the admin of this instance.",
    assistant_busy: "The assistant's provider is busy. Try again in a few minutes.",
    assistant_model_missing:
      "The assistant's provider does not have the model that is set. Tell the admin of this instance.",
    assistant_request_refused:
      "The assistant's provider did not take this request. Start a new chat and ask for less at once. If that does not help, tell the admin of this instance.",
    assistant_declined: "The assistant declined to answer this. Ask in another way.",
    assistant_timeout: "The assistant took too long to answer. Try again, or ask for less at once.",
    assistant_unreachable:
      "This server got no answer from the assistant's provider. Try again later. If that does not help, tell the admin of this instance.",
  },

  /** The same for what this server refuses or cannot do, by its code. */
  refusals: {
    unauthenticated: "You are signed out. Sign in again to ask the assistant.",
    forbidden: "You can no longer change this diagram, so you cannot ask the assistant about it.",
    not_found:
      "The assistant is turned off, or you can no longer open this diagram. Load the page again to see which.",
    body_too_large: "This chat is too large to send. Start a new chat and ask for less at once.",
    assistant_answering:
      "Your last message is still being answered, maybe in another tab. Wait for that answer or stop it, then try again.",
    busy: "The assistant is answering too many people right now. Try again in a minute.",
    revision_conflict: "The server has an older version of this diagram. Try again in a moment.",
    suggestion_does_not_fit:
      "The diagram has changed, so the answer cannot go on from its changes. Ask for the rest in a new message.",
    message_too_long: "This message is too long. Make it shorter and try again.",
    internal:
      "Something went wrong on this server. Try again. If that does not help, tell its admin.",
    unreachable: "The server could not be reached. Check your connection and try again.",
    answer_broke_off: "The connection was lost before the answer was complete. Try again.",
    changes_not_stored:
      "Your last changes are not on the server yet, so the assistant would not see them. Try again once they are saved.",
  },
  /** For a code this version of the app does not know. */
  unknownProblem:
    "The assistant could not answer. Load the page again. If that does not help, tell the admin of this instance.",
};
