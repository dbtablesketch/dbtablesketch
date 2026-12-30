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
  /**
   * The part of the screenshot phones show up close, in its own pixels, as wide as `width` and as
   * tall as the frame. Its edges run between the tables, so nothing is cut through.
   * Null for the drawn chat.
   */
  phoneCrop: { left: number; top: number; width: number } | null;
  durationMs: number;
};

/** The size of every screenshot, and the shape of the frame on phones. */
export const aiScreenshotSize = { width: 2160, height: 1290 };
export const aiPhoneFrameRatio = 7 / 8;

export const aiQuestion = "Which tables do I need for gift cards?";

export const aiSteps: readonly AiStep[] = [
  {
    id: "ask",
    label: "Ask",
    description: "Write your question. The app adds your schema and how to answer.",
    screenshot: "ai-ask",
    imageDescription:
      "The dialog Take to your AI, with the question about gift cards and the text to copy, for all 18 tables.",
    phoneCrop: { left: 562, top: 52, width: 1036 },
    durationMs: 4500,
  },
  {
    id: "answer",
    label: "Paste into any chat",
    description: "Use the AI you already have. No key, no extra account.",
    screenshot: null,
    imageDescription:
      "A chat: the question about gift cards, and an answer with two tables as a block of changes.",
    phoneCrop: null,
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
    phoneCrop: { left: 396, top: 132, width: 514 },
    durationMs: 6000,
  },
  {
    id: "apply",
    label: "Apply it",
    description: "One click puts it on the canvas, and one undo takes all of it back.",
    screenshot: "ai-applied",
    imageDescription:
      "The same diagram after applying, with the two gift card tables in the Orders group.",
    phoneCrop: { left: 692, top: 140, width: 504 },
    durationMs: 5000,
  },
];
