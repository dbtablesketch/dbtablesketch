// Two tabs with one diagram of the browser (PG-19.6): what a save does with what the other tab saved.
import { afterEach, describe, expect, test, vi } from "vitest";

import { CoreRequestError } from "#lib/core";

import {
  blogId,
  blogWith,
  browser,
  closePages,
  describeDiagram,
  documentOf,
  saveUntilAsked,
  stateOf,
} from "./merge-test-browser.ts";

afterEach(closePages);

type Browser = ReturnType<typeof browser>;

const otherTab = "the other tab";
const waitForAnotherTime = () => new Promise((resolve) => setTimeout(resolve, 3));

/** The blog open and saved in two tabs, and no longer linked to its file where a test is not about it. */
async function openInTwoTabs(thisBrowser: Browser, { isLinked = false } = {}) {
  const first = await thisBrowser.openLinkedBlog();
  if (!isLinked) {
    await first.controller.unlinkFile();
  }
  const second = await thisBrowser.openPage();
  await second.controller.openSaved(blogId);
  await waitForAnotherTime();
  return { first, second };
}

describe("Saving what another tab saved too", () => {
  test("PG-19.6 merges without a question, and one undo gives mine back", async () => {
    const { first, second } = await openInTwoTabs(browser());
    await second.controller.rename("Second");
    expect(await second.controller.save()).toEqual({ ok: true, fileProblem: null });
    await describeDiagram(first, "First");

    expect(await first.controller.save()).toEqual({ ok: true, fileProblem: null, isMerged: true });
    const both = { name: "Second", description: "First" };
    expect(documentOf(await first.storage.load(blogId))).toMatchObject(both);
    expect(first.merged).toMatchObject([{ sourceNames: [otherTab], count: 1, stepCount: 1 }]);
    expect(first.session.history.undoLabel).toBe(`Merge changes from ${otherTab}`);
    await first.session.undo();
    expect(first.controller.diagramName).toBe("Blog");

    // And back again: the second tab merges what the first saved.
    await second.controller.rename("Second again");
    expect(await second.controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(documentOf(await second.storage.load(blogId))).toMatchObject({
      name: "Second again",
      description: "First",
    });
  });

  test("PG-08.2 PG-19.6 a new name from the diagram list stays with what is changed here", async () => {
    const { first } = await openInTwoTabs(browser());
    await first.storage.rename(blogId, "From the list");
    await describeDiagram(first, "First");

    expect(await first.controller.save()).toMatchObject({ ok: true, isMerged: true });
    const both = { name: "From the list", description: "First" };
    expect(documentOf(await first.storage.load(blogId))).toMatchObject(both);
    expect(first.controller.diagramName).toBe("From the list");
    // It is known by now, and so is one that was there when the diagram was opened.
    expect(await first.controller.save()).toEqual({ ok: true, fileProblem: null });
    await first.storage.rename(blogId, "From the list again");
    await first.controller.openSaved(blogId);
    expect(await first.controller.save()).toEqual({ ok: true, fileProblem: null });
  });

  test("PG-08.2 PG-19.3 a name given here and in the diagram list is asked about", async () => {
    const { first } = await openInTwoTabs(browser());
    await first.storage.rename(blogId, "From the list");
    await first.controller.rename("First");
    const { saving, question } = await saveUntilAsked(first);
    expect(question.conflicts).toMatchObject([
      { fieldName: "name", before: "Blog", mine: "First", other: "From the list" },
    ]);
    question.choose("diagram name", "other");
    first.controller.answerMerge("merge");
    await saving;
    expect(documentOf(await first.storage.load(blogId)).name).toBe("From the list");
  });

  test("PG-19.6 asks about what contradicts, and Cancel leaves everything", async () => {
    const thisBrowser = browser();
    const { first, second } = await openInTwoTabs(thisBrowser);
    await second.controller.rename("Second");
    await second.controller.save();
    await first.controller.rename("First");
    const before = await stateOf(first, thisBrowser);

    const { saving, question } = await saveUntilAsked(first);
    expect(question.source).toEqual({ place: "other_tab", name: otherTab });
    first.controller.answerMerge("cancel");
    expect(await saving).toMatchObject({ ok: false, reason: "file_changed" });
    expect(await stateOf(first, thisBrowser)).toEqual(before);

    const again = await saveUntilAsked(first);
    first.controller.answerMerge("overwrite");
    expect(await again.saving).toEqual({ ok: true, fileProblem: null });
    expect(documentOf(await first.storage.load(blogId)).name).toBe("First");
  });

  test("PG-19.6 opens the other tab's version in place of mine", async () => {
    const { first, second } = await openInTwoTabs(browser());
    await second.controller.rename("Second");
    await second.controller.save();
    await first.controller.rename("First");
    const { saving } = await saveUntilAsked(first);
    first.controller.answerMerge("open_file_version");
    await saving;
    expect(first.controller.diagramName).toBe("Second");
    expect(first.controller.hasUnsavedChanges).toBe(false);
    expect(first.controller.recoveryDraft).toBeNull();
    expect(first.merged).toEqual([]);
  });

  test("PG-19.6 where nothing can be merged, it asks which version to keep", async () => {
    const { first, second } = await openInTwoTabs(browser());
    await second.controller.rename("Second");
    await second.controller.save();
    await describeDiagram(first, "First");
    first.core.refusal.error = new CoreRequestError("merge_refused", "No", "merge.review", {
      reason: "other_is_locked",
    });
    expect(await first.controller.save()).toMatchObject({ ok: false, reason: "file_changed" });
    expect(first.controller.fileChangedQuestion).toEqual({
      fileName: "",
      refusal: "other_is_locked",
      place: "other_tab",
    });
    expect(documentOf(await first.storage.load(blogId)).name).toBe("Second");

    expect(await first.controller.overwriteChangedFile()).toEqual({ ok: true, fileProblem: null });
    expect(documentOf(await first.storage.load(blogId))).toMatchObject({
      name: "Blog",
      description: "First",
    });
  });

  test("PG-19.6 PG-19.7 autosave stops before it writes over the other tab's version and says so", async () => {
    const { first, second } = await openInTwoTabs(browser({ isAutosaveOn: true }));
    await second.controller.rename("Second");
    await second.controller.save();
    await describeDiagram(first, "First");
    await first.controller.keepEditing();
    await vi.waitFor(() =>
      expect(first.controller.saveStatus).toEqual({ kind: "changed_in_other_tab" }),
    );
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(documentOf(await first.storage.load(blogId))).toMatchObject({
      name: "Second",
      description: "",
    });
    expect(first.controller.hasUnsavedChanges).toBe(true);
    expect(first.merged).toEqual([]);

    expect(await first.controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(first.controller.saveStatus.kind).toBe("saved");
  });

  test("PG-19.6 a draft made before the other tab saved is merged once it is restored", async () => {
    const thisBrowser = browser();
    const { first, second } = await openInTwoTabs(thisBrowser);
    await second.controller.rename("Second");
    await second.controller.save();
    await waitForAnotherTime();
    await describeDiagram(first, "First");
    first.controller.noteChange();
    await first.controller.flushDraft();

    // The first tab is loaded again.
    const reloaded = await thisBrowser.openPage();
    await reloaded.controller.openSaved(blogId);
    expect(reloaded.controller.diagramName).toBe("Second");
    expect(reloaded.controller.recoveryDraft).not.toBeNull();
    await reloaded.controller.restoreRecoveryDraft();
    expect(reloaded.controller.diagramName).toBe("Blog");
    expect(await reloaded.controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(documentOf(await reloaded.storage.load(blogId))).toMatchObject({
      name: "Second",
      description: "First",
    });
  });
});

describe("Saving when another tab and the file both changed", () => {
  test("PG-19.6 what the other tab wrote in both places is asked once and merged once", async () => {
    const thisBrowser = browser();
    const { first, second } = await openInTwoTabs(thisBrowser, { isLinked: true });
    await second.controller.rename("Second");
    expect(await second.controller.save()).toEqual({ ok: true, fileProblem: null });
    await first.controller.rename("First");

    const { saving, question } = await saveUntilAsked(first);
    expect(question.source.place).toBe("other_tab");
    first.controller.answerMerge("merge");
    expect(await saving).toMatchObject({ ok: true, fileProblem: null });
    expect(first.core.review.mock.calls.length).toBeLessThanOrEqual(2);
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({ name: "First" });
    expect(first.session.history.undoLabel).toBe(`Merge changes from ${otherTab}`);
  });

  test("PG-19.6 both are merged, and one message names both", async () => {
    const thisBrowser = browser();
    const { first, second } = await openInTwoTabs(thisBrowser, { isLinked: true });
    await second.controller.rename("Second");
    await second.controller.save();
    thisBrowser.file.changeElsewhere(blogWith({ name: "Second", description: "In the file" }));

    expect(await first.controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({
      name: "Second",
      description: "In the file",
    });
    expect(first.merged).toMatchObject([
      { sourceNames: [otherTab, "blog.dbts.json"], stepCount: 2 },
    ]);
  });
});

describe("Before the diagram is locked", () => {
  test("PG-19.8 what changed elsewhere is taken in and nothing is written yet", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await describeDiagram(page, "Mine");
    const theirs = blogWith({ name: "Theirs" });
    thisBrowser.file.changeElsewhere(theirs);

    const { refused, merged } = await page.controller.mergeBeforeLock();
    expect(refused).toBeNull();
    expect(merged).toMatchObject({ count: 1 });
    expect(page.merged).toEqual([]);
    expect(page.controller.diagramName).toBe("Theirs");
    expect(thisBrowser.file.disk.text).toBe(theirs);

    await page.session.apply("Lock", [{ op: "diagram.lock", locked: true }]);
    expect(await page.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({
      name: "Theirs",
      description: "Mine",
      settings: { locked: true },
    });
  });

  test("PG-19.8 Cancel refuses the lock, and without changes nothing is asked", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    expect(await page.controller.mergeBeforeLock()).toEqual({ refused: null, merged: null });
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    const asking = page.controller.mergeBeforeLock();
    await vi.waitFor(() => expect(page.controller.mergeQuestion).not.toBeNull());
    page.controller.answerMerge("cancel");
    expect((await asking).refused).toMatchObject({ ok: false, reason: "file_changed" });
  });
});
