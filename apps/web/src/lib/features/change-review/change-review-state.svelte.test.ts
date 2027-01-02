// The review over the editor (AI-07.3, AI-07.4, PR-03.6) with a session that answers as the core
// does; the real core and the screen are in tests/e2e/change-review.spec.ts and
// tests/server/change-review-live.spec.ts.
import type { Operation } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CoreRequestError } from "#lib/core";
import { changeReviewStateMessages as labels } from "#lib/i18n/change-review-state-messages.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { ChangeReviewState, showWhatIsNew, type Misfit } from "./change-review-state.svelte.ts";
import { ReviewOutdatedError } from "./review-outdated-error.ts";
import type { PatchReview, ReviewedPatch } from "./reviewed-changes.ts";

vi.mock("./load-change-review.ts", () => ({
  loadChangeReview: () => Promise.resolve({ default: {} }),
}));

const operations: Operation[] = [{ op: "table.update", id: "posts-id", set: { name: "articles" } }];
const givenOperations: Operation[] = [
  ...operations,
  { op: "layout.move", moves: [{ id: "new", x: 0, y: 0 }] },
];
const request = { title: "Rename posts", operations, undoLabel: "Apply changes from an answer" };

const base = new TextEncoder().encode(
  JSON.stringify({ schema: { tables: [{ id: "posts-id", name: "posts", columns: [] }] } }),
).buffer as ArrayBuffer;

const answerWith = (digest: string) => ({ digest, ops: givenOperations }) as PatchReview;
const goneError = () =>
  new CoreRequestError("not_found", "Table posts-id does not exist", "patch.review", {
    op_index: 0,
    id: "posts-id",
  });

/** A state over an editor whose session answers with `digest`, or fails with `failure`. */
function openEditor() {
  const listeners = new Set<() => void>();
  const editor = $state({
    openCount: 1,
    isEditingHere: true,
    refusal: null as string | null,
    isCovered: false,
  });
  const core = { digest: "first", failure: null as Error | null };
  const session = {
    onChange: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    whenEditsSettle: () => Promise.resolve(),
    serialize: vi.fn(() => Promise.resolve(base)),
    reviewPatch: vi.fn(() =>
      core.failure ? Promise.reject(core.failure) : Promise.resolve(answerWith(core.digest)),
    ),
    applyReviewed: vi.fn(() => Promise.resolve<number | null>(7)),
  };
  const showApplied = vi.fn();
  const tellClosed = vi.fn();
  const openDiagram = () => ({
    openCount: editor.openCount,
    isEditingHere: editor.isEditingHere,
  });
  const review = new ChangeReviewState({
    session: session as unknown as CoreSession,
    gridStep: () => 12,
    openDiagram,
    isCanvasCovered: () => editor.isCovered,
    changeRefusal: () => editor.refusal,
    showApplied,
    tellClosed,
  });
  cleanups.push(() => review.stop());
  return {
    review,
    editor,
    core,
    session,
    showApplied,
    tellClosed,
    listeners,
    /** What the effect of `followEditor` does in a browser; effects do not run here. */
    noteEditor: () => review.noteEditor(openDiagram(), editor.refusal !== null),
    changeDiagram: () => listeners.forEach((listener) => listener()),
  };
}

const cleanups: (() => void)[] = [];
/** Lets what waits for answers go on, without the time going on. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("document", { activeElement: null, body: null, querySelector: () => null });
});

afterEach(async () => {
  cleanups.splice(0).forEach((cleanUp) => cleanUp());
  // The focus goes back a moment after a review was closed.
  await settle();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the review over the editor", () => {
  test("AI-04.5 checking changes shows nothing, and says which operation does not run", async () => {
    const { review, core, session } = openEditor();
    expect(await review.checkChanges({ operations, hasOwnIds: true })).toEqual({
      answer: answerWith("first"),
    });
    expect(session.serialize).not.toHaveBeenCalled();
    core.failure = goneError();
    expect(
      await review.checkChanges({ operations, hasOwnIds: true, nameOf: () => "posts" }),
    ).toEqual({
      problem: labels.doesNotFit(1, "Table posts does not exist"),
      failed: { index: 0, code: "not_found", objectId: "posts-id" },
    });
    core.failure = new Error("The core stopped");
    expect(await review.checkChanges({ operations })).toEqual({
      problem: "The core stopped",
      failed: null,
    });
    expect(review.screen).toBeNull();
  });

  test("AI-04.4 what a card listed is applied with its digest, or nothing", async () => {
    const { review, editor, session, showApplied } = openEditor();
    const listed = { answer: answerWith("first") };
    expect(await review.applyListed(listed, "Apply")).toEqual({ undoStep: 7 });
    expect(session.applyReviewed).toHaveBeenCalledExactlyOnceWith(
      "Apply",
      { ops: givenOperations, digest: "first" },
      12,
    );
    expect(showApplied).toHaveBeenCalledExactlyOnceWith(listed.answer);

    session.applyReviewed.mockRejectedValueOnce(
      new CoreRequestError("conflict", "Not the ones that were reviewed", "patch.apply"),
    );
    expect(await review.applyListed(listed, "Apply")).toEqual({
      problem: "Not the ones that were reviewed",
      isOutdated: true,
    });
    editor.refusal = "The code has errors.";
    expect(await review.applyListed(listed, "Apply")).toEqual({
      problem: "The code has errors.",
      isOutdated: false,
    });
    editor.refusal = null;
    editor.isCovered = true;
    expect(await review.applyListed(listed, "Apply")).toEqual({
      problem: labels.covered,
      isOutdated: false,
    });
    editor.isCovered = false;
    void review.show(request);
    await settle();
    expect(await review.applyListed(listed, "Apply")).toEqual({
      problem: labels.alreadyOpen,
      isOutdated: false,
    });
    expect(session.applyReviewed).toHaveBeenCalledTimes(2);
    expect(showApplied).toHaveBeenCalledOnce();
  });

  test("AI-10.4 what handed the changes over is told when the review is there, and not when they are refused", async () => {
    const { review, core } = openEditor();
    const onShown = vi.fn(() => expect(review.screen).toBeNull());
    core.failure = goneError();
    const refusedOutcome = review.show({ ...request, onShown });
    await settle();
    expect((await refusedOutcome).outcome).toBe("refused");
    expect(onShown).not.toHaveBeenCalled();
    core.failure = null;
    void review.show({ ...request, onShown });
    await settle();
    expect(onShown).toHaveBeenCalledOnce();
    expect(review.screen).not.toBeNull();
  });

  test("AI-07.4 Apply sends the operations and the digest that were shown, then says it is done", async () => {
    const { review, session, showApplied, listeners } = openEditor();
    const outcome = review.show(request);
    await settle();
    expect(session.reviewPatch).toHaveBeenCalledExactlyOnceWith({
      ops: operations,
      gives_ids: true,
      snap_step: 12,
    });
    expect(review.screen?.title).toBe("Rename posts");
    expect(session.applyReviewed).not.toHaveBeenCalled();

    await review.apply(review.reviewed!);
    expect(await outcome).toEqual({ outcome: "applied" });
    expect(session.applyReviewed).toHaveBeenCalledExactlyOnceWith(
      "Apply changes from an answer",
      { ops: givenOperations, digest: "first" },
      12,
    );
    expect(showApplied).toHaveBeenCalledOnce();
    expect(review.isOpen).toBe(false);
    expect(review.screen).toBeNull();
    expect(listeners.size).toBe(0);
  });

  test("AI-07.2 the focus goes back to a button that is still hidden in the first frames", async () => {
    vi.stubGlobal("requestAnimationFrame", (work: (time: number) => void) =>
      setTimeout(() => work(0), 16),
    );
    let isVisible = false;
    class PageButton extends HTMLElement {
      override isConnected = true;
      override focus = vi.fn(() => {
        if (isVisible) {
          Object.assign(document, { activeElement: this });
        }
      });
    }
    const button = new PageButton();
    Object.assign(document, { activeElement: button });
    const { review } = openEditor();
    const outcome = review.show(request);
    await settle();
    // The covered editor loses the focus.
    Object.assign(document, { activeElement: null });
    review.close();
    await outcome;
    await vi.advanceTimersByTimeAsync(40);
    expect(document.activeElement).toBeNull();
    isVisible = true;
    await vi.advanceTimersByTimeAsync(40);
    expect(document.activeElement).toBe(button);
  });

  test("PR-03.6 Close changes nothing", async () => {
    const { review, session } = openEditor();
    const outcome = review.show(request);
    await settle();
    review.close();
    expect(await outcome).toEqual({ outcome: "closed" });
    expect(session.applyReviewed).not.toHaveBeenCalled();
    expect(session.serialize).toHaveBeenCalledWith({ markSaved: false });
  });

  test("AI-07.3 changes that do not run are refused and not shown", async () => {
    const { review, core } = openEditor();
    core.failure = goneError();
    expect(await review.show(request)).toEqual({
      outcome: "refused",
      reason: "Change 1 cannot be made: Table posts-id does not exist",
      operationIndex: 0,
    });
    expect(review.isOpen).toBe(false);
  });

  test("a second review, and one under another screen, are refused", async () => {
    const { review, editor } = openEditor();
    editor.isCovered = true;
    expect(await review.show(request)).toMatchObject({ reason: labels.covered });
    editor.isCovered = false;
    void review.show(request);
    expect(review.isOpen).toBe(true);
    expect(await review.show(request)).toMatchObject({ reason: labels.alreadyOpen });
    await settle();
    expect(review.screen).not.toBeNull();
  });

  test("PR-03.6 it follows the diagram once a second at most, and says when the list is another", async () => {
    const { review, core, session, changeDiagram } = openEditor();
    void review.show(request);
    await settle();
    for (let change = 0; change < 10; change += 1) {
      changeDiagram();
      await vi.advanceTimersByTimeAsync(90);
    }
    expect(session.reviewPatch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(session.reviewPatch).toHaveBeenCalledTimes(2);
    // Later looks keep the ids and the places of the first.
    expect(session.reviewPatch).toHaveBeenLastCalledWith({
      ops: givenOperations,
      gives_ids: false,
      snap_step: 12,
    });
    expect(review.notice).toBeNull();

    core.digest = "second";
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.notice).toBe(labels.diagramChanged);
    expect(review.reviewed?.answer.digest).toBe("second");
    await vi.advanceTimersByTimeAsync(5000);
    expect(session.reviewPatch).toHaveBeenCalledTimes(3);
  });

  test("PR-03.6 PR-03.7 a change that comes while it looks is in the review that stays", async () => {
    const { review, core, session, changeDiagram } = openEditor();
    void review.show(request);
    await settle();
    // The core takes its time for the next look, which began before the last change.
    session.reviewPatch.mockImplementationOnce(
      () =>
        new Promise((resolve) => setTimeout(() => resolve(answerWith("before the last")), 1500)),
    );
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1100);
    expect(session.reviewPatch).toHaveBeenCalledTimes(2);
    core.digest = "last";
    changeDiagram();
    await vi.advanceTimersByTimeAsync(5000);
    expect(review.reviewed?.answer.digest).toBe("last");
    expect(session.reviewPatch).toHaveBeenCalledTimes(3);
  });

  test("AI-07.3 what no longer fits says why in names, and fits again once the reason is gone", async () => {
    const { review, core, session, changeDiagram } = openEditor();
    void review.show(request);
    await settle();
    core.failure = goneError();
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.refusal).toBe("Change 1 cannot be made: Table posts does not exist");
    expect(review.reviewed?.answer.digest).toBe("first");
    await review.apply(review.reviewed!);
    expect(session.applyReviewed).not.toHaveBeenCalled();

    core.failure = null;
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.refusal).toBeNull();
  });

  test("AI-07.3 a conflict applies nothing and shows the new review", async () => {
    const { review, core, session, showApplied } = openEditor();
    void review.show(request);
    await settle();
    session.applyReviewed.mockRejectedValueOnce(
      new CoreRequestError("conflict", "The changes are others by now", "patch.apply"),
    );
    core.digest = "second";
    await review.apply(review.reviewed!);
    expect(showApplied).not.toHaveBeenCalled();
    expect(review.reviewed?.answer.digest).toBe("second");
    expect(review.notice).toBe(labels.diagramChanged);
    expect(review.refusal).toBeNull();
    expect(review.isOpen).toBe(true);
  });

  test("AI-07.3 a refusal that a new review would not have stays", async () => {
    const { review, session } = openEditor();
    void review.show(request);
    await settle();
    session.applyReviewed.mockRejectedValueOnce(new Error("Too many tables"));
    await review.apply(review.reviewed!);
    expect(review.refusal).toBe("Too many tables");
    expect(session.reviewPatch).toHaveBeenCalledOnce();
  });

  test("RT-04.3 without the right to change the diagram the review stays and Apply goes", async () => {
    const { review, editor, session, noteEditor } = openEditor();
    void review.show(request);
    await settle();
    editor.refusal = "You can no longer edit this diagram.";
    noteEditor();
    expect(review.refusal).toBe("You can no longer edit this diagram.");
    await review.apply(review.reviewed!);
    expect(session.applyReviewed).not.toHaveBeenCalled();
    expect(review.screen).not.toBeNull();
    editor.refusal = null;
    noteEditor();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.refusal).toBeNull();
    expect(session.reviewPatch).toHaveBeenCalledTimes(2);
  });

  test("it closes with a word when the diagram is opened again or edited in another tab", async () => {
    for (const [change, reason] of [
      [{ openCount: 2 }, labels.closedByReopening],
      [{ isEditingHere: false }, labels.closedByTakeOver],
    ] as const) {
      const { review, editor, tellClosed, noteEditor } = openEditor();
      const outcome = review.show(request);
      await settle();
      noteEditor();
      expect(tellClosed).not.toHaveBeenCalled();
      Object.assign(editor, change);
      noteEditor();
      expect(await outcome).toEqual({ outcome: "closed" });
      expect(tellClosed).toHaveBeenCalledExactlyOnceWith(reason);
    }
  });
});

describe("changes that have their ids", () => {
  const withIds = { ...request, hasOwnIds: true, isShownWithoutFit: true };

  test("AI-07.3 they keep their ids from the first look on, and the core hears what was listed before", async () => {
    const { review, session } = openEditor();
    const firstChanges = {
      added: [],
      changed: [],
      removed: [],
      schemas: { added: [], changed: [], removed: [] },
    };
    void review.show({ ...withIds, firstChanges });
    await settle();
    expect(session.reviewPatch).toHaveBeenCalledExactlyOnceWith({
      ops: operations,
      gives_ids: false,
      first_changes: firstChanges,
      snap_step: 12,
    });
  });

  test("PR-05.2 AI-07.3 what does not fit opens with the reason in names, and can be applied once it fits", async () => {
    const { review, core, session, changeDiagram } = openEditor();
    core.failure = goneError();
    const outcome = review.show({ ...withIds, nameOf: () => "posts" });
    await settle();
    expect(review.screen).not.toBeNull();
    expect(review.reviewed).toBeNull();
    expect(review.refusal).toBe("Change 1 cannot be made: Table posts does not exist");

    core.failure = null;
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.refusal).toBeNull();
    await review.apply(review.reviewed!);
    expect(session.applyReviewed).toHaveBeenCalledExactlyOnceWith(
      request.undoLabel,
      { ops: givenOperations, digest: "first" },
      12,
    );
    expect(await outcome).toEqual({ outcome: "applied" });
  });

  test("PR-05.2 with a list of what was meant the diagram shows as it is, and the changes again once they fit", async () => {
    const { review, core, changeDiagram } = openEditor();
    const listed = {
      added: [],
      changed: [],
      removed: [],
      schemas: { added: [], changed: [], removed: [] },
    };
    const describeMisfit = vi.fn(({ nameOf }: Misfit) => `Gone: ${nameOf("posts-id")}`);
    void review.show({
      ...withIds,
      firstChanges: listed,
      changedNotice: "It is another one now.",
      describeMisfit,
    });
    await settle();
    expect(review.reviewed).not.toBeNull();
    expect(review.unfitting).toBeNull();

    core.failure = goneError();
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.reviewed).toBeNull();
    expect(review.unfitting).toEqual({ base, listed });
    expect(review.refusal).toBe("Gone: posts");
    expect(describeMisfit.mock.lastCall?.[0].operation).toEqual(givenOperations[0]);

    core.failure = null;
    changeDiagram();
    await vi.advanceTimersByTimeAsync(1000);
    expect(review.unfitting).toBeNull();
    expect(review.reviewed).not.toBeNull();
    expect(review.refusal).toBeNull();
    expect(review.notice).toBe("It is another one now.");
  });

  test("PR-07.4 to whom Apply is not offered nothing is applied, and nobody says why", async () => {
    const { review, editor, session } = openEditor();
    const may = $state({ apply: false });
    editor.refusal = "You can no longer edit this diagram.";
    void review.show({ ...withIds, isApplyOffered: () => may.apply });
    await settle();
    expect(review.isApplyOffered).toBe(false);
    expect(review.refusal).toBeNull();
    await review.apply(review.reviewed!);
    expect(session.applyReviewed).not.toHaveBeenCalled();
    may.apply = true;
    expect(review.isApplyOffered).toBe(true);
    expect(review.refusal).toBe("You can no longer edit this diagram.");
  });

  test("AI-07.3 a review whose signal ends closes, and nothing is applied from it", async () => {
    const { review, session } = openEditor();
    const chat = new AbortController();
    const outcome = review.show({ ...withIds, signal: chat.signal });
    await settle();
    const shown = review.reviewed!;
    chat.abort();
    expect(await outcome).toEqual({ outcome: "closed" });
    await review.apply(shown);
    expect(session.applyReviewed).not.toHaveBeenCalled();
    expect(await review.show({ ...withIds, signal: chat.signal })).toEqual({ outcome: "closed" });
  });

  test("AI-07.3 what is being applied when the signal ends is told as applied", async () => {
    const { review, session } = openEditor();
    const chat = new AbortController();
    const outcome = review.show({ ...withIds, signal: chat.signal });
    await settle();
    let finish = () => {};
    session.applyReviewed.mockReturnValueOnce(
      new Promise<number | null>((resolve) => (finish = () => resolve(7))),
    );
    const applying = review.apply(review.reviewed!);
    chat.abort();
    finish();
    await applying;
    expect(await outcome).toEqual({ outcome: "applied" });
  });

  test("PR-05.4 somebody else can apply them, with what was reviewed", async () => {
    const { review, session } = openEditor();
    const applyReviewed = vi.fn(() => Promise.resolve());
    const onApplied = vi.fn();
    void review.show({ ...withIds, applyReviewed, onApplied });
    await settle();
    const shown = review.reviewed!;
    await review.apply(shown);
    expect(applyReviewed).toHaveBeenCalledExactlyOnceWith(shown);
    expect(onApplied).toHaveBeenCalledExactlyOnceWith(shown, null);
    expect(session.applyReviewed).not.toHaveBeenCalled();
  });

  test("PR-05.4 when somebody else finds another diagram it is looked at again, and says so", async () => {
    const { review, core, session } = openEditor();
    const applyReviewed = vi.fn(() => Promise.reject(new ReviewOutdatedError("Look again.")));
    void review.show({ ...withIds, applyReviewed, changedNotice: "It is another one now." });
    await settle();
    core.digest = "second";
    const lookCount = session.reviewPatch.mock.calls.length;
    await review.apply(review.reviewed!);
    expect(session.reviewPatch).toHaveBeenCalledTimes(lookCount + 1);
    expect(review.reviewed?.answer.digest).toBe("second");
    expect(review.notice).toBe("It is another one now.");
    expect(review.refusal).toBeNull();
    expect(review.isOpen).toBe(true);
  });

  test("PR-04.3 after a lost connection the person hears it and can try again", async () => {
    const { review } = openEditor();
    const applyReviewed = vi.fn(() => Promise.resolve());
    applyReviewed.mockRejectedValueOnce(new Error("The server could not be reached."));
    const outcome = review.show({ ...withIds, applyReviewed });
    await settle();
    await review.apply(review.reviewed!);
    expect(review.notice).toBe("The server could not be reached.");
    expect(review.refusal).toBeNull();
    await review.apply(review.reviewed!);
    expect(await outcome).toEqual({ outcome: "applied" });
  });

  test("PR-04.8 what is asked before Apply applies nothing after a no, and the review goes on", async () => {
    const { review, editor, noteEditor, tellClosed } = openEditor();
    const applyReviewed = vi.fn(() => Promise.resolve());
    const askBeforeApplying = vi.fn(() => Promise.resolve(false));
    const outcome = review.show({ ...withIds, applyReviewed, askBeforeApplying });
    await settle();
    await review.apply(review.reviewed!);
    expect(applyReviewed).not.toHaveBeenCalled();
    expect(review.notice).toBeNull();
    expect(review.isOpen).toBe(true);

    // The diagram is opened again while the question is there: that counts after the answer.
    askBeforeApplying.mockImplementationOnce(async () => {
      editor.openCount += 1;
      noteEditor();
      expect(review.isOpen).toBe(true);
      return false;
    });
    await review.apply(review.reviewed!);
    expect(await outcome).toEqual({ outcome: "closed" });
    expect(tellClosed).toHaveBeenCalledOnce();
  });

  test("PR-04.8 a diagram that is opened again to apply them does not close the review before it is done", async () => {
    const { review, editor, noteEditor, showApplied, tellClosed } = openEditor();
    const applyReviewed = vi.fn(async () => {
      editor.openCount += 1;
      noteEditor();
    });
    const outcome = review.show({
      ...withIds,
      applyReviewed,
      askBeforeApplying: () => Promise.resolve(true),
    });
    await settle();
    await review.apply(review.reviewed!);
    expect(await outcome).toEqual({ outcome: "applied" });
    expect(showApplied).toHaveBeenCalledOnce();
    expect(tellClosed).not.toHaveBeenCalled();
  });

  test("AI-07.1 trying changes shows nothing", async () => {
    const { review, core } = openEditor();
    expect(await review.tryChanges(withIds)).toEqual({
      reviewed: { base, answer: answerWith("first") },
    });
    core.failure = goneError();
    expect(await review.tryChanges({ ...withIds, nameOf: () => "posts" })).toEqual({
      problem: "Change 1 cannot be made: Table posts does not exist",
    });
    expect(review.isOpen).toBe(false);
  });
});

describe("where the view goes after Apply", () => {
  const whole = { x: 0, y: 0, w: 5000, h: 5000 };
  const places: Record<string, typeof whole> = {
    tags: { x: 100, y: 100, w: 200, h: 100 },
    far: { x: 4000, y: 4000, w: 200, h: 100 },
    users: { x: 0, y: 0, w: 200, h: 100 },
  };

  /** Where the view went for these changes. */
  function viewAfter(changes: { added?: unknown[]; changed?: unknown[] }, bounds = whole) {
    const viewport = { width: 1000, height: 800, zoom: 1, centerOn: vi.fn(), fitTo: vi.fn() };
    const boundsOf = (ids: Iterable<string>) => {
      const known = [...ids].flatMap((id) => places[id] ?? []);
      return known.length === 0 ? null : known.length === 1 ? known[0]! : whole;
    };
    const review = { added: [], changed: [], ...changes } as unknown as ReviewedPatch["answer"];
    showWhatIsNew(review, { bounds: () => bounds, boundsOf }, viewport);
    return { centered: viewport.centerOn.mock.calls, fitted: viewport.fitTo.mock.calls };
  }
  const table = (id: string): Partial<PatchReview["added"][number]> => ({ kind: "table", id });
  const column = (tableId: string): Partial<PatchReview["added"][number]> => ({
    kind: "column",
    id: "column",
    table_id: tableId,
  });

  test("AI-08.3 it goes to new tables first, then to new columns, then to what changed", () => {
    expect(viewAfter({ added: [table("tags"), column("users")] }).centered).toEqual([
      [places.tags],
    ]);
    expect(viewAfter({ added: [column("users")], changed: [table("far")] }).centered).toEqual([
      [places.users],
    ]);
    expect(viewAfter({ changed: [table("far")] }).centered).toEqual([[places.far]]);
    expect(viewAfter({}).centered).toEqual([]);
  });

  test("AI-08.1 what is larger than the view, or all there is, is shown whole", () => {
    expect(viewAfter({ added: [table("tags"), table("far")] }).fitted).toEqual([[whole]]);
    expect(viewAfter({ added: [table("tags")] }, places.tags).fitted).toEqual([[places.tags]]);
  });
});
