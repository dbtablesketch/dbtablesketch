// Saving a linked file that changed elsewhere (PG-19): what the storage controller reads, asks, writes
// and keeps around a merge, with the core's merge stood in for (merge-test-browser.ts).
import { afterEach, describe, expect, test, vi } from "vitest";

import { CoreRequestError, startCoreWorker } from "#lib/core";
import { TableCapError } from "#lib/state/table-cap.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";

import {
  blogId,
  blogWith,
  browser,
  bytesOf,
  closePages,
  describeDiagram,
  documentOf,
  mergeStep,
  saveUntilAsked,
  stateOf,
  textOf,
} from "./merge-test-browser.ts";

afterEach(closePages);

describe("Saving a linked file that changed elsewhere", () => {
  test("PG-19.2 PG-19.5 both sides are saved without a question, and one undo gives mine back", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    const { controller, session, storage, merged } = page;
    await describeDiagram(page, "Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));

    expect(await controller.save()).toEqual({ ok: true, fileProblem: null, isMerged: true });

    expect(controller.mergeQuestion).toBeNull();
    expect(controller.fileChangedQuestion).toBeNull();
    const fileText = thisBrowser.file.disk.text;
    expect(JSON.parse(fileText)).toMatchObject({ name: "Theirs", description: "Mine" });
    expect(textOf(await storage.load(blogId))).toBe(fileText);
    expect(controller.hasUnsavedChanges).toBe(false);
    expect(await thisBrowser.keptBaseText()).toBe(fileText);
    expect(merged).toMatchObject([{ sourceNames: ["blog.dbts.json"], count: 1, stepCount: 1 }]);
    expect(documentOf(merged[0]!.before)).toMatchObject({ name: "Blog", description: "Mine" });

    expect(session.history.undoLabel).toBe(mergeStep);
    await session.undo();
    expect(documentOf(await session.serialize({ markSaved: false }))).toMatchObject({
      name: "Blog",
      description: "Mine",
    });
    expect(thisBrowser.file.disk.text).toBe(fileText);
  });

  test("PG-19.3 Cancel leaves the document, the file, the browser's copy and the unsaved state", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    const before = await stateOf(page, thisBrowser);

    const { saving, question } = await saveUntilAsked(page);
    expect(question.conflicts).toMatchObject([
      { type: "field", fieldName: "name", before: "Blog", mine: "Mine", other: "Theirs" },
    ]);
    expect(page.controller.isSaving).toBe(false);
    page.controller.answerMerge("cancel");

    expect(await saving).toEqual({
      ok: false,
      reason: "file_changed",
      fileName: "blog.dbts.json",
    });
    expect(await stateOf(page, thisBrowser)).toEqual(before);
    expect(page.controller.mergeQuestion).toBeNull();
    expect(page.merged).toEqual([]);
    expect((await saveUntilAsked(page)).question.choices).toEqual({});
  });

  test("PG-19.3 Cancel without a change of mine leaves the diagram saved", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    await page.controller.save();
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    page.core.review.mockImplementationOnce(async () => ({
      merged: 0,
      conflicts: [
        {
          key: "diagram name",
          kind: "diagram",
          id: blogId,
          name: "Mine",
          table_name: null,
          field: "name",
          row: null,
          before: "Blog",
          mine: "Mine",
          other: "Theirs",
          deleted_by: null,
          rule: null,
          also: [],
        },
      ],
      other_text_changed: false,
    }));
    const { saving } = await saveUntilAsked(page);
    page.controller.answerMerge("cancel");
    await saving;
    expect(page.controller.hasUnsavedChanges).toBe(false);
  });

  test("PG-19.3 Merge takes the chosen side, and a second Save waits for the same answer", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs", description: "Theirs too" }));

    const { saving, question } = await saveUntilAsked(page);
    const savingAgain = page.controller.save();
    expect(question.mergedCount).toBe(1);
    question.choose("diagram name", "other");
    page.controller.answerMerge("merge");

    const saved = { ok: true, fileProblem: null, isMerged: true };
    expect(await saving).toEqual(saved);
    expect(await savingAgain).toEqual(saved);
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({
      name: "Theirs",
      description: "Theirs too",
    });
    expect(thisBrowser.file.writes).toHaveLength(2);
    expect(page.merged).toMatchObject([{ count: 2, stepCount: 1 }]);
  });

  test("PG-19.9 code that both sides changed is said in the question and in the message", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    page.core.code.isChangedOnBothSides = true;
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs", description: "Theirs too" }));
    const { saving, question } = await saveUntilAsked(page);
    expect(question.isOtherTextLeftOut).toBe(true);
    page.controller.answerMerge("merge");
    await saving;
    expect(page.merged).toMatchObject([{ count: 1, isOtherTextLeftOut: true }]);
  });

  for (const { isChangedOnBothSides, told } of [
    { isChangedOnBothSides: false, told: [] },
    { isChangedOnBothSides: true, told: [{ count: null, isOtherTextLeftOut: true }] },
  ]) {
    test(`PG-19.9 where nothing else came in there is ${told.length} message (code changed on both sides: ${isChangedOnBothSides})`, async () => {
      const thisBrowser = browser();
      const page = await thisBrowser.openLinkedBlog();
      page.core.code.isChangedOnBothSides = isChangedOnBothSides;
      await page.controller.rename("Mine");
      thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
      const { saving } = await saveUntilAsked(page);
      page.controller.answerMerge("merge");
      expect(await saving).toMatchObject({ ok: true });
      expect(page.merged).toHaveLength(told.length);
      expect(page.merged).toMatchObject(told);
    });
  }

  test("PG-19.3 autosave writes nothing while the question is open, and goes on after Cancel", async () => {
    const thisBrowser = browser({ isAutosaveOn: true });
    const page = await thisBrowser.openLinkedBlog();
    const { controller, storage } = page;
    await controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    const { saving } = await saveUntilAsked(page);
    controller.noteChange();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(documentOf(await storage.load(blogId)).name).toBe("Blog");

    controller.answerMerge("cancel");
    await saving;
    await vi.waitFor(async () => expect(documentOf(await storage.load(blogId)).name).toBe("Mine"));
    expect(JSON.parse(thisBrowser.file.disk.text).name).toBe("Theirs");
  });

  test("PG-19.8 Overwrite and Open the file's version end the question", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs", description: "Theirs too" }));
    const overwriting = await saveUntilAsked(page);
    page.controller.answerMerge("overwrite");
    expect(await overwriting.saving).toEqual({ ok: true, fileProblem: null });
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({ name: "Mine", description: "" });

    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs again" }));
    await page.controller.rename("Mine again");
    const opening = await saveUntilAsked(page);
    page.controller.answerMerge("open_file_version");
    expect(await opening.saving).toMatchObject({ ok: false, reason: "file_changed" });
    expect(page.controller.diagramName).toBe("Theirs again");
    expect(page.controller.hasUnsavedChanges).toBe(false);
    expect(page.merged).toEqual([]);
  });

  test("PG-19.3 a file that changes again behind the question is merged from there, and nothing is asked twice", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    const { saving } = await saveUntilAsked(page);
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs", description: "Later" }));
    page.controller.answerMerge("merge");

    expect(await saving).toMatchObject({ ok: true, isMerged: true });
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({
      name: "Mine",
      description: "Later",
    });
    expect(page.merged).toMatchObject([{ count: 1, stepCount: 2 }]);
  });

  test("PG-19.3 without permission any more the browser has the merged diagram, and the next Save writes it", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    const theirs = blogWith({ name: "Theirs", description: "Theirs too" });
    thisBrowser.file.changeElsewhere(theirs);
    const { saving } = await saveUntilAsked(page);
    thisBrowser.file.disk.permission = "denied";
    page.controller.answerMerge("merge");

    expect(await saving).toEqual({ ok: true, fileProblem: "permission_denied", isMerged: true });
    expect(page.controller.hasUnsavedChanges).toBe(true);
    expect(thisBrowser.file.disk.text).toBe(theirs);
    expect(documentOf(await page.storage.load(blogId))).toMatchObject({
      name: "Mine",
      description: "Theirs too",
    });
    // The stored diagram has the file's changes, so the file is the base from now on.
    expect(await thisBrowser.keptBaseText()).toBe(theirs);

    thisBrowser.file.disk.permission = "granted";
    expect(await page.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(JSON.parse(thisBrowser.file.disk.text)).toMatchObject({
      name: "Mine",
      description: "Theirs too",
    });
  });

  test("PG-19.2 a merged diagram that was not stored leaves the old base, so a new page merges again", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    const baseText = await thisBrowser.keptBaseText();
    await describeDiagram(page, "Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    vi.spyOn(page.storage, "save").mockRejectedValue(new StorageError("full", "No room"));
    expect(await page.controller.save()).toMatchObject({ ok: false, reason: "storage" });
    expect(page.merged).toHaveLength(1);
    expect(await thisBrowser.keptBaseText()).toBe(baseText);

    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    expect(nextPage.controller.diagramName).toBe("Blog");
    expect(await nextPage.controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(nextPage.controller.diagramName).toBe("Theirs");
  });

  test("PG-19.2 after a crash of the core the merged diagram is opened again, not the one from before", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await describeDiagram(page, "Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    vi.spyOn(page.storage, "save").mockRejectedValue(new StorageError("full", "No room"));
    await page.controller.save();

    page.controller.noteCrash();
    await page.session.restart(startCoreWorker(), "test");
    await page.controller.reopenAfterCrash();
    expect(documentOf(await page.session.serialize({ markSaved: false }))).toMatchObject({
      name: "Theirs",
      description: "Mine",
    });
    expect(page.controller.hasUnsavedChanges).toBe(true);
  });

  for (const { details, refusal } of [
    { details: { reason: "other_diagram" }, refusal: "other_diagram" },
    { details: { reason: "other_is_locked" }, refusal: "other_is_locked" },
    { details: { reason: "code_has_errors", side: "mine" }, refusal: "my_code_has_errors" },
    { details: { reason: "code_has_errors", side: "other" }, refusal: "other_code_has_errors" },
  ]) {
    test(`PG-19.8 a merge refused as ${refusal} asks the old choice with the reason`, async () => {
      const thisBrowser = browser();
      const page = await thisBrowser.openLinkedBlog();
      const theirs = blogWith({ name: "Theirs" });
      thisBrowser.file.changeElsewhere(theirs);
      page.core.refusal.error = new CoreRequestError(
        "merge_refused",
        "No",
        "merge.review",
        details,
      );
      expect(await page.controller.save()).toMatchObject({ ok: false, reason: "file_changed" });
      expect(page.controller.fileChangedQuestion).toEqual({ fileName: "blog.dbts.json", refusal });
      expect(page.controller.mergeQuestion).toBeNull();
      expect(thisBrowser.file.disk.text).toBe(theirs);
    });
  }

  test("PG-09.7 a locked diagram takes no changes, so the old choice stands", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    await page.session.apply("Lock", [{ op: "diagram.lock", locked: true }]);
    expect(await page.controller.save()).toMatchObject({ ok: false, reason: "file_changed" });
    expect(page.controller.fileChangedQuestion).toEqual({ fileName: "blog.dbts.json" });
    expect(page.core.review).not.toHaveBeenCalled();
  });

  test("PG-19.2 a file that was only touched is saved without a merge or a message", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await describeDiagram(page, "Mine");
    thisBrowser.file.changeElsewhere(thisBrowser.file.disk.text);
    expect(await page.controller.save()).toEqual({ ok: true, fileProblem: null });
    expect(page.core.review).not.toHaveBeenCalled();
    expect(page.merged).toEqual([]);
    expect(JSON.parse(thisBrowser.file.disk.text).description).toBe("Mine");
  });

  test("PG-02.2 more tables than the playground allows are not merged, and nothing is written", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    const theirs = blogWith({ name: "Theirs" });
    thisBrowser.file.changeElsewhere(theirs);
    vi.spyOn(page.session, "applyMerge").mockRejectedValue(new TableCapError(2));
    const before = await stateOf(page, thisBrowser);
    expect(await page.controller.save()).toMatchObject({ ok: false, reason: "not_merged" });
    expect(await stateOf(page, thisBrowser)).toEqual(before);
    expect(bytesOf(thisBrowser.file.disk.text)).toEqual(bytesOf(theirs));
  });
});
