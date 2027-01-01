// A linked file that changes again while it is merged, and autosave beside a changed file (PG-19.7).
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  closePages,
  blogId,
  blogWith,
  browser,
  describeDiagram,
  documentOf,
} from "./merge-test-browser.ts";

afterEach(closePages);

type Browser = ReturnType<typeof browser>;
type Page = Awaited<ReturnType<Browser["openLinkedBlog"]>>;

/** Another program writes the file right after each of the next saves in the browser. */
function changeFileAfterEachStore(page: Page, { file }: Browser, versions: string[]): void {
  const store = page.storage.save.bind(page.storage);
  vi.spyOn(page.storage, "save").mockImplementation(async (...saved) => {
    await store(...saved);
    const version = versions.shift();
    if (version !== undefined) {
      file.changeElsewhere(version);
    }
  });
}

const fileOf = ({ file }: Browser) => JSON.parse(file.disk.text) as unknown;

describe("A file that changes once more before it is written", () => {
  test("PG-19.7 is merged again from there", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await describeDiagram(page, "Mine");
    changeFileAfterEachStore(page, thisBrowser, [blogWith({ name: "Theirs" })]);

    expect(await page.controller.save()).toEqual({ ok: true, fileProblem: null, isMerged: true });
    const both = { name: "Theirs", description: "Mine" };
    expect(fileOf(thisBrowser)).toMatchObject(both);
    expect(documentOf(await page.storage.load(blogId))).toMatchObject(both);
    expect(page.controller.hasUnsavedChanges).toBe(false);
    expect(page.merged).toMatchObject([{ count: 1, stepCount: 1 }]);
  });

  test("PG-19.7 is merged as often as it changes, with one message about all of it", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    changeFileAfterEachStore(page, thisBrowser, [
      blogWith({ name: "Theirs", description: "Later" }),
      blogWith({ name: "Latest", description: "Later" }),
    ]);

    expect(await page.controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(fileOf(thisBrowser)).toMatchObject({ name: "Latest", description: "Later" });
    expect(thisBrowser.file.writes).toHaveLength(2);
    expect(page.merged).toMatchObject([{ sourceNames: ["blog.dbts.json"], stepCount: 3 }]);
  });

  test("PG-19.7 asks when it then contradicts, and Cancel leaves the file", async () => {
    const thisBrowser = browser();
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    const theirs = blogWith({ name: "Theirs" });
    changeFileAfterEachStore(page, thisBrowser, [theirs]);
    const saving = page.controller.save();
    await vi.waitFor(() => expect(page.controller.mergeQuestion).not.toBeNull());
    page.controller.answerMerge("cancel");

    expect(await saving).toMatchObject({ ok: false, reason: "file_changed" });
    expect(thisBrowser.file.disk.text).toBe(theirs);
    expect(page.controller.hasUnsavedChanges).toBe(true);
  });
});

describe("Autosave beside a changed file", () => {
  test("PG-19.7 merges nothing and says so in the status, also over further edits, until Save merges", async () => {
    const thisBrowser = browser({ isAutosaveOn: true });
    const page = await thisBrowser.openLinkedBlog();
    const { controller, storage } = page;
    const theirs = blogWith({ name: "Theirs" });
    thisBrowser.file.changeElsewhere(theirs);
    for (const description of ["Mine", "Mine again"]) {
      await describeDiagram(page, description);
      controller.noteChange();
      await vi.waitFor(async () => {
        expect(documentOf(await storage.load(blogId)).description).toBe(description);
        expect(controller.saveStatus).toEqual({ kind: "changed_elsewhere" });
      });
    }
    expect(thisBrowser.file.disk.text).toBe(theirs);
    expect(controller.diagramName).toBe("Blog");
    expect(page.core.review).not.toHaveBeenCalled();
    expect(page.notices).toEqual([
      { foundBy: "autosave", fileName: "blog.dbts.json", canMerge: true },
    ]);

    expect(await controller.save()).toMatchObject({ ok: true, isMerged: true });
    expect(fileOf(thisBrowser)).toMatchObject({ name: "Theirs", description: "Mine again" });
    expect(controller.saveStatus.kind).toBe("saved");
  });

  test("PG-19.7 the status stays after Cancel, and a diagram opened again finds the change", async () => {
    const thisBrowser = browser({ isAutosaveOn: true });
    const page = await thisBrowser.openLinkedBlog();
    await page.controller.rename("Mine");
    thisBrowser.file.changeElsewhere(blogWith({ name: "Theirs" }));
    page.controller.noteChange();
    await vi.waitFor(() => expect(page.controller.saveStatus.kind).toBe("changed_elsewhere"));
    const saving = page.controller.save();
    await vi.waitFor(() => expect(page.controller.mergeQuestion).not.toBeNull());
    page.controller.answerMerge("cancel");
    await saving;
    expect(page.controller.saveStatus.kind).toBe("changed_elsewhere");

    const nextPage = await thisBrowser.openPage();
    await nextPage.controller.openSaved(blogId);
    await nextPage.controller.tellWhenFileChanged();
    expect(nextPage.controller.saveStatus.kind).toBe("changed_elsewhere");
    expect(nextPage.notices).toMatchObject([{ foundBy: "opening", canMerge: true }]);
  });
});
