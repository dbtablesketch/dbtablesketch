// A browser with the blog's linked file and its tabs, for the tests of merging what changed elsewhere
// (PG-19). The merge itself is the Rust core's, which Vitest does not have, so a small one of the
// diagram's name and description stands in for it here; the end-to-end tests have the real one.
import { IDBFactory } from "fake-indexeddb";
import { expect, vi } from "vitest";

import type { Diagram, RequestResult } from "@dbtablesketch/core-protocol";

import blogFileText from "../../../../../../packages/file-format/fixtures/valid/blog.dbts.json?raw";
import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { openBrowserDatabase, sharedDatabaseConnection } from "#lib/storage/browser-database.ts";
import { BrowserStorage } from "#lib/storage/browser-storage.ts";
import { FileLinks, type FileLink } from "#lib/storage/file-links.ts";
import { FileStorage, openedFileFromFile } from "#lib/storage/file-storage.ts";
import { RecoveryDrafts } from "#lib/storage/recovery-drafts.ts";

import { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";
import type { FileChangedNotice } from "./file-changed-notice.ts";
import type { MergedChanges } from "./merge-view.ts";

export const blogId = (JSON.parse(blogFileText) as { id: string }).id;
export const mergeStep = "Merge changes from blog.dbts.json";
const mergedFields = ["name", "description"] as const;
type MergedField = (typeof mergedFields)[number];

export const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;
export const textOf = (bytes: ArrayBuffer) => new TextDecoder().decode(bytes);
export const documentOf = (bytes: ArrayBuffer) => JSON.parse(textOf(bytes)) as Diagram;

/** The blog with other fields, as another program writes the file. */
export const blogWith = (fields: Partial<Pick<Diagram, MergedField>>) =>
  `${JSON.stringify({ ...JSON.parse(blogFileText), ...fields }, null, 2)}\n`;

/** A file on the device that other programs write too. */
function deviceFile(text: string) {
  const disk = { text, lastModified: 1_000, permission: "granted" as "granted" | "denied" };
  const writes: string[] = [];
  const write = (newText: string) => {
    disk.text = newText;
    disk.lastModified += 1_000;
  };
  const handle = {
    kind: "file",
    name: "blog.dbts.json",
    getFile: async () =>
      new File([disk.text], "blog.dbts.json", { lastModified: disk.lastModified }),
    createWritable: async () => {
      if (disk.permission === "denied") {
        throw new DOMException("", "NotAllowedError");
      }
      let written = "";
      return {
        write: async (bytes: ArrayBuffer) => void (written += textOf(bytes)),
        close: async () => {
          writes.push(written);
          write(written);
        },
        abort: async () => undefined,
      };
    },
    queryPermission: async () => disk.permission,
    requestPermission: async () => disk.permission,
    isSameEntry: async () => true,
  } as unknown as FileSystemFileHandle;
  return { disk, handle, writes, changeElsewhere: write };
}

/** The links of fake handles, which IndexedDB cannot store. */
class LinksOfOneFile extends FileLinks {
  fileHandle: FileSystemFileHandle | null = null;

  override async read(diagramId: string): Promise<FileLink | null> {
    const link = await super.read(diagramId);
    return link && { ...link, fileHandle: this.fileHandle! };
  }

  override write(link: FileLink, baseBytes: ArrayBuffer | null = null): Promise<void> {
    this.fileHandle = link.fileHandle;
    const fileHandle = { kind: "file", name: link.fileName } as unknown as FileSystemFileHandle;
    return super.write({ ...link, fileHandle }, baseBytes);
  }
}

/** Merges the name and the description as the core would, with a conflict where both sides changed one. */
function mergeNames(session: CoreSession) {
  const refusal: { error: Error | null } = { error: null };
  const code = { isChangedOnBothSides: false };
  const canDo = session.can.bind(session);
  vi.spyOn(session, "can").mockImplementation(
    (capability) => capability.startsWith("merge.") || canDo(capability),
  );
  async function changedFields(base: ArrayBuffer, other: ArrayBuffer) {
    if (refusal.error) {
      throw refusal.error;
    }
    const [before, mine, theirs] = [
      documentOf(base),
      documentOf(await session.serialize({ markSaved: false })),
      documentOf(other),
    ];
    const changed = mergedFields.filter(
      (field) => theirs[field] !== before[field] && theirs[field] !== mine[field],
    );
    const isConflict = (field: MergedField) => mine[field] !== before[field];
    return { before, mine, theirs, changed, isConflict };
  }
  const review = vi
    .spyOn(session, "reviewMerge")
    .mockImplementation(async (base, other): Promise<RequestResult<"merge.review">> => {
      const { before, mine, theirs, changed, isConflict } = await changedFields(base, other);
      return {
        merged: changed.filter((field) => !isConflict(field)).length,
        conflicts: changed.filter(isConflict).map((field) => ({
          key: `diagram ${field}`,
          kind: "diagram",
          id: blogId,
          name: mine.name,
          table_name: null,
          field,
          row: null,
          before: before[field],
          mine: mine[field],
          other: theirs[field],
          deleted_by: null,
          rule: null,
          also: [],
        })),
        other_text_changed: code.isChangedOnBothSides,
      };
    });
  vi.spyOn(session, "applyMerge").mockImplementation(async (label, { base, other, choices }) => {
    const { theirs, changed, isConflict } = await changedFields(base, other);
    const taken = changed.filter(
      (field) => !isConflict(field) || choices[`diagram ${field}`] === "other",
    );
    await session.apply(label, [
      {
        op: "diagram.update",
        set: Object.fromEntries(taken.map((field) => [field, theirs[field]])),
      },
    ]);
  });
  return { refusal, review, code };
}

const sessions: CoreSession[] = [];
/** After each test. */
export function closePages(): void {
  for (const session of sessions.splice(0)) {
    session.close();
  }
}

/** One browser with the blog's file; `openPage` is a tab. */
export function browser({ isAutosaveOn = false } = {}) {
  const databaseFactory = new IDBFactory();
  const database = sharedDatabaseConnection(() => openBrowserDatabase(databaseFactory));
  const fileLinks = new LinksOfOneFile(database);
  const file = deviceFile(blogFileText);
  async function openPage() {
    const session = new CoreSession(startCoreWorker());
    sessions.push(session);
    await session.start("test");
    const storage = new BrowserStorage({ database });
    const merged: MergedChanges[] = [];
    const notices: FileChangedNotice[] = [];
    const controller = new DiagramStorageController({
      session,
      storage,
      files: new FileStorage({
        chooseFileWithInput: async () => null,
        download: () => undefined,
        showOpenFilePicker: async () => [],
        showSaveFilePicker: async () => file.handle,
      }),
      fileLinks,
      recoveryDrafts: new RecoveryDrafts(database),
      isAutosaveOn: () => isAutosaveOn,
      autosaveQuietMilliseconds: 5,
      loadFileMerge: () => import("./file-merge.svelte.ts"),
      onMerged: (changes) => merged.push(changes),
      onFileChanged: (notice) => notices.push(notice),
    });
    return { session, storage, controller, merged, notices, core: mergeNames(session) };
  }
  /** The blog opened from its file and saved, so that the browser has it too. */
  async function openLinkedBlog() {
    const page = await openPage();
    await page.controller.openFile(
      await openedFileFromFile(await file.handle.getFile(), file.handle),
    );
    expect(await page.controller.save()).toEqual({ ok: true, fileProblem: null });
    return page;
  }
  /** What the browser has as the base of the next merge. */
  async function keptBaseText(): Promise<string | null> {
    const link = await fileLinks.read(blogId);
    const bytes = link && (await fileLinks.readBase(link));
    return bytes && textOf(bytes);
  }
  return { file, openPage, openLinkedBlog, keptBaseText };
}

export type Page = Awaited<ReturnType<ReturnType<typeof browser>["openLinkedBlog"]>>;

export async function describeDiagram({ session }: Page, description: string): Promise<void> {
  await session.apply("Describe", [{ op: "diagram.update", set: { description } }]);
}

/** Everything that Cancel has to leave as it was. */
export async function stateOf(
  { session, storage, controller }: Page,
  { file }: ReturnType<typeof browser>,
) {
  return {
    document: textOf(await session.serialize({ markSaved: false })),
    browserCopy: textOf(await storage.load(blogId)),
    fileText: file.disk.text,
    undoLabel: session.history.undoLabel,
    hasUnsavedChanges: controller.hasUnsavedChanges,
    stamp: controller.link?.stamp,
  };
}

/** Saves until the question is asked; both sides have changed the name. */
export async function saveUntilAsked(page: Page) {
  const saving = page.controller.save();
  await vi.waitFor(() => expect(page.controller.mergeQuestion).not.toBeNull());
  return { saving, question: page.controller.mergeQuestion! };
}
