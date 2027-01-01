// The line that says what a suggestion does (AI-07.1).
import { expect, test } from "vitest";

import { answerCardMessages } from "./answer-card-messages.ts";
import { assistantMessages } from "./assistant-messages.ts";
import { assistantSettingsMessages } from "./assistant-settings-messages.ts";

test("AI-07.1 the counts are one line: added, changed, removed, then the layout", () => {
  expect(
    answerCardMessages.suggestion.counts({
      changes: [
        { kind: "column", mark: "changed", count: 1 },
        { kind: "table", mark: "added", count: 3 },
        { kind: "index", mark: "removed", count: 2 },
        { kind: "note", mark: "added", count: 0 },
      ],
      layoutChangeCount: 2,
    }),
  ).toBe("3 tables added, 1 column changed, 2 indexes removed, 2 layout changes");
});

test("AI-07.1 a suggestion that only moves things says so", () => {
  expect(answerCardMessages.suggestion.counts({ changes: [], layoutChangeCount: 1 })).toBe(
    "1 layout change",
  );
});

test("AI-01.6 the person and the admin read that a review also sends the issues and how names are written", () => {
  const sentWithReview = "the issues of the diagram and how its names are written";
  expect(assistantMessages.consent.sent.join("\n")).toContain(sentWithReview);
  expect(assistantSettingsMessages.description).toContain(sentWithReview);
});
