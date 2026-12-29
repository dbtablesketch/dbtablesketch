// What `suggest_changes` takes, hands to the review and answers an agent (MC-08.3, MC-08.4), over a
// stand-in for the review. The real one is in tests/e2e/agent-suggest-changes.spec.ts.
import { beforeEach, expect, test, vi } from "vitest";

import type {
  ReviewOutcome,
  ReviewRequest,
} from "#lib/features/change-review/change-review-state.svelte.ts";
import type { ReviewedPatch } from "#lib/features/change-review/reviewed-changes.ts";

import { suggestChangesTool, type ReviewForAgent } from "./suggest-changes.ts";

const counted = vi.hoisted(() => ({
  counts: { added: 1, changed: 2, removed: 0 },
  layoutChangeCount: 0,
  isEmpty: false,
}));
vi.mock("#lib/features/change-review/reviewed-changes.ts", () => ({
  reviewedChanges: () => counted,
}));

const operations = [
  { op: "table.update", id: "posts", set: { name: "articles" } },
  { op: "table.delete", id: "coupons" },
];
const input = { title: " Rename posts ", patch: { ops: operations } };

/** A review that is opened, refused and closed by the test. */
function standInReview() {
  const outcome = Promise.withResolvers<ReviewOutcome>();
  const review = {
    isOpen: false as boolean,
    reviewed: null as ReviewedPatch | null,
    show: vi.fn((request: ReviewRequest) => {
      void request;
      return outcome.promise;
    }),
    close: vi.fn(() => outcome.resolve({ outcome: "closed" })),
  } satisfies ReviewForAgent;
  return {
    review,
    end: outcome.resolve,
    /** The core has tried the changes, and the review is about to cover the editor. */
    open: () => {
      review.reviewed = { answer: {} } as ReviewedPatch;
      review.show.mock.calls[0]?.[0].onShown?.();
    },
  };
}

const callWith = (
  review: ReviewForAgent,
  given: Record<string, unknown> = input,
  signal = new AbortController().signal,
) => suggestChangesTool(review).run(given, signal);

beforeEach(() => {
  counted.layoutChangeCount = 0;
  counted.isEmpty = false;
});

test("MC-08.3 it answers when the changes are shown, not when the person has decided", async () => {
  const { review, open, end } = standInReview();
  const answering = callWith(review);
  open();
  const answer = await answering;
  expect(answer).toContain("1 added, 2 changed, 0 removed. The diagram is as it was.");
  expect(answer).toContain("The person decides");
  expect(review.show.mock.calls[0]?.[0]).toMatchObject({
    title: "Rename posts",
    operations,
    undoLabel: "Apply changes from an agent",
  });
  expect(review.close).not.toHaveBeenCalled();
  end({ outcome: "applied" });
});

test("MC-08.3 it counts layout changes, and says when there is nothing to apply", async () => {
  counted.layoutChangeCount = 2;
  const withLayout = standInReview();
  const answering = callWith(withLayout.review);
  withLayout.open();
  expect(await answering).toContain("0 removed and 2 layout changes.");

  counted.isEmpty = true;
  const withoutChanges = standInReview();
  const answeringNothing = callWith(withoutChanges.review);
  withoutChanges.open();
  expect(await answeringNothing).toContain("nothing in it to apply");
});

test("MC-08.4 a change that does not run is named by its place and operation", async () => {
  const { review, end } = standInReview();
  const answering = callWith(review);
  end({
    outcome: "refused",
    reason: "Change 2 cannot be made: The table is gone",
    operationIndex: 1,
  });
  await expect(answering).rejects.toMatchObject({
    code: "does_not_run",
    message: expect.stringMatching(
      /^Change 2 cannot be made: The table is gone\nChange 2 is the operation table\.delete/,
    ) as string,
  });
});

test("MC-08.4 a review that cannot be shown says why", async () => {
  const { review, end } = standInReview();
  const answering = callWith(review);
  end({ outcome: "refused", reason: "Go back to the diagram first.", operationIndex: null });
  await expect(answering).rejects.toMatchObject({
    code: "not_shown",
    message: expect.stringContaining("Go back to the diagram first.") as string,
  });
});

test("MC-08.4 an open review stays, and the agent is told that one is waiting", async () => {
  const { review } = standInReview();
  review.isOpen = true;
  await expect(callWith(review)).rejects.toMatchObject({ code: "review_open" });
  expect(review.show).not.toHaveBeenCalled();
});

test("MC-08.4 when the tool goes while the core works, nothing is shown", async () => {
  const { review, open } = standInReview();
  const offered = new AbortController();
  const answering = callWith(review, input, offered.signal);
  offered.abort();
  open();
  await expect(answering).rejects.toMatchObject({ code: "tool_gone" });
  expect(review.close).toHaveBeenCalledOnce();
});

test("MC-08.3 a title has 1 to 80 characters after trimming", async () => {
  for (const title of [undefined, 7, "  ", "a".repeat(81)]) {
    const { review } = standInReview();
    await expect(callWith(review, { ...input, title })).rejects.toMatchObject({
      code: "wrong_input",
      message: 'The field "title" has to be a text of 1 to 80 characters.',
    });
    expect(review.show).not.toHaveBeenCalled();
  }
  const { review, open } = standInReview();
  const answering = callWith(review, { ...input, title: ` ${"🗂".repeat(80)} ` });
  open();
  await expect(answering).resolves.toContain("1 added");
});

test("MC-08.3 a patch that is none is refused before the review", async () => {
  for (const [given, message] of [
    [{ title: "A" }, 'The field "patch" has to be an object'],
    [{ title: "A", patch: { ops: [] } }, "with at least one"],
    [
      { title: "A", patch: { ops: [{ id: "posts" }] } },
      "Change 1 could not be made: it has no name",
    ],
    [{ title: "A", patch: { version: 2, ops: operations } }, "another version"],
    [{ ...input, apply: true }, 'There is no field "apply"'],
  ] as const) {
    const { review } = standInReview();
    await expect(callWith(review, given)).rejects.toMatchObject({
      code: "wrong_input",
      message: expect.stringContaining(message) as string,
    });
    expect(review.show).not.toHaveBeenCalled();
  }
});

test("MC-08.3 a patch may come as its JSON", async () => {
  const { review, open } = standInReview();
  const answering = callWith(review, { ...input, patch: JSON.stringify(input.patch) });
  open();
  await answering;
  expect(review.show.mock.calls[0]?.[0].operations).toEqual(operations);
});
