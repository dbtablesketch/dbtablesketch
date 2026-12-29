// The four steps of "Take to your AI" on the landing page. The pictures are real: an answer in the
// app's own format, pasted into the app, reviewed and applied to the Online shop template. Only the
// chat between them is drawn, since it can be any.

export type AiStep = {
  id: "ask" | "answer" | "review" | "apply";
  label: string;
  description: string;
  /** The screenshot in `public/landing`, without its theme; null for the drawn chat. */
  screenshot: string | null;
  imageDescription: string;
  /** The part phones show (CSS object-position). */
  focus: string;
  durationMs: number;
};

export const aiQuestion = "Which tables do I need for gift cards?";

export const aiSteps: readonly AiStep[] = [
  {
    id: "ask",
    label: "Ask",
    description: "Write your question. The app adds your schema and how to answer.",
    screenshot: "ai-ask",
    imageDescription:
      "The dialog Take to your AI, with the question about gift cards and the text to copy, for all 18 tables.",
    focus: "50% 50%",
    durationMs: 4500,
  },
  {
    id: "answer",
    label: "Paste into any chat",
    description: "Use the AI you already have. No key, no extra account.",
    screenshot: null,
    imageDescription:
      "A chat: the question about gift cards, and an answer with two tables as a block of changes.",
    focus: "50% 50%",
    durationMs: 4500,
  },
  {
    id: "review",
    label: "Review every change",
    description:
      "Paste the answer back. What it adds is green on your diagram, and nothing changed yet.",
    screenshot: "ai-review",
    imageDescription:
      "The review of an answer: the new tables gift_cards and gift_card_uses in green on the diagram, the changed orders table in amber, and the list of changes beside it.",
    focus: "22% 0%",
    durationMs: 6000,
  },
  {
    id: "apply",
    label: "Apply it",
    description: "One click puts it on the canvas, and one undo takes all of it back.",
    screenshot: "ai-applied",
    imageDescription:
      "The same diagram after applying, with the two gift card tables in the Orders group.",
    focus: "40% 0%",
    durationMs: 5000,
  },
];
