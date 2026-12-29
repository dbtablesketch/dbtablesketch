// The words of Take to your AI (AI-10), loaded with its dialog only.
import { diagramLinkMessages } from "./diagram-link-messages.ts";
import { messages } from "./en.ts";

const counted = (count: number, one: string, many: string) =>
  `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;

export const takeToAiMessages = {
  title: messages.menus.takeToAi,
  description:
    "Copy a text about this diagram and paste it into any AI chat. Nothing is sent from here.",
  scopeHeading: "What to take",
  scopes: { selection: "Selection", diagram: "Whole diagram" },
  nothingSelected: "Nothing is selected",
  tableCount: (count: number) => counted(count, "table", "tables"),
  groupCount: (count: number) => counted(count, "group", "groups"),
  noteCount: (count: number) => counted(count, "note", "notes"),
  question: "Your question",
  questionPlaceholder: "Which tables do I need for gift cards?",
  textHeading: "The text",
  /** A chat counts tokens its own way, so this is only about right. */
  tokens: (count: number) => `about ${counted(count, "token", "tokens")}`,
  writing: "Writing the text...",
  copy: "Copy",
  copied: "Copied",
  copiedAnnouncement: "The text is copied. Paste it into your AI chat.",
  copyByHand: "The browser did not copy the text. It is selected: copy it with Ctrl+C or Cmd+C.",
  close: "Close",
};

/** The part of the dialog that takes the chat's answer (AI-10.4 to AI-10.6). */
export const answerMessages = {
  heading: "The answer",
  hint: "Paste everything the chat wrote. You see its changes before anything is applied.",
  placeholder: "Paste the answer here",
  showChanges: "Show changes",
  checking: "Looking for the changes...",
  /** Above the review of the changes, and the name of their undo step (D6). */
  reviewTitle: "Changes from an answer",
  undoLabel: "Apply changes from an answer",
  nothing: "No changes were found in this text.",
  schemaInstead: {
    sql: "This answer has SQL in place of changes.",
    dbml: "This answer has DBML in place of changes.",
  },
  openInImport: "Open in Import",
  anotherDiagram: "This answer belongs to another diagram.",
  tooLarge: "This answer is over the limit of 10 MB.",
  tooDeep: diagramLinkMessages.pastedChanges.tooDeep,
  notJson: (line: number | null) =>
    line === null
      ? "The changes in this answer are not valid JSON."
      : `The changes in this answer are not valid JSON: see line ${line.toLocaleString("en-US")}.`,
  patch: diagramLinkMessages.pastedChanges,
};
