// The words of Take to your AI (AI-10), loaded with its dialog only.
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
