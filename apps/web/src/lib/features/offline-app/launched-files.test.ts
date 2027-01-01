// Files the system hands to the installed app (PG-18.7), with a made-up queue and handles.
import { beforeEach, expect, test, vi } from "vitest";

const toast = vi.hoisted(() => ({ error: vi.fn(), warning: vi.fn() }));
vi.mock("@dbtablesketch/ui/components/ui/sonner/index.js", () => ({ toast }));

import {
  openLaunchedFiles,
  type LaunchedFilesOptions,
  type LaunchQueue,
} from "./launched-files.ts";

beforeEach(() => {
  vi.clearAllMocks();
});

function fileHandle(name: string, readProblem?: Error): FileSystemFileHandle {
  return {
    kind: "file",
    name,
    getFile: async () => {
      if (readProblem) {
        throw readProblem;
      }
      return new File(["{}"], name);
    },
  } as unknown as FileSystemFileHandle;
}

/** Launches the app with these files, and answers what was opened where. */
async function launch(
  files: readonly FileSystemHandle[] | undefined,
  openFile: LaunchedFilesOptions["openFile"] = async () => {},
) {
  const onLaunched = vi.fn();
  const openFileCall = vi.fn(openFile);
  const launchQueue: LaunchQueue = { setConsumer: (consumer) => consumer({ files }) };
  openLaunchedFiles({ launchQueue, onLaunched, openFile: openFileCall });
  // Each file is read and opened after the one before it.
  await new Promise((resolve) => setTimeout(resolve, 20));
  const opened = openFileCall.mock.calls.map(([file, { where }]) => ({ file, where }));
  return { onLaunched, opened };
}

test("PG-18.7 a launched file opens here with its handle, so it is linked", async () => {
  const handle = fileHandle("orders.dbts.json");
  const { onLaunched, opened } = await launch([handle]);
  expect(onLaunched).toHaveBeenCalledOnce();
  expect(opened).toHaveLength(1);
  expect(opened[0]).toMatchObject({
    where: "here",
    file: { name: "orders.dbts.json", isLaunched: true, stamp: { size: 2 } },
  });
  expect(opened[0]?.file.handle).toBe(handle);
});

test("PG-18.7 a start of the app without files opens nothing", async () => {
  const folder = { kind: "directory", name: "Projects" } as FileSystemHandle;
  for (const files of [undefined, [], [folder]]) {
    const { onLaunched, opened } = await launch(files);
    expect(onLaunched).not.toHaveBeenCalled();
    expect(opened).toEqual([]);
  }
});

test("PG-18.7 of several files the first opens here and the others in windows of their own", async () => {
  const { opened } = await launch(["a", "b", "c"].map((name) => fileHandle(`${name}.dbts.json`)));
  expect(opened.map(({ file, where }) => [file.name, where])).toEqual([
    ["a.dbts.json", "here"],
    ["b.dbts.json", "new_window"],
    ["c.dbts.json", "new_window"],
  ]);
  expect(toast.warning).not.toHaveBeenCalled();
});

test("PG-18.7 one message names the files whose windows the browser blocked", async () => {
  await launch(
    ["a", "b", "c"].map((name) => fileHandle(`${name}.dbts.json`)),
    async (_file, { where, onWindowBlocked }) => {
      if (where === "new_window") {
        onWindowBlocked();
      }
    },
  );
  expect(toast.warning).toHaveBeenCalledExactlyOnceWith("2 files were not opened", {
    description: expect.stringContaining("b.dbts.json, c.dbts.json") as string,
  });
});

test("PG-18.7 a file that cannot be read says why, and the next one still opens", async () => {
  const { opened } = await launch([
    fileHandle("gone.dbts.json", new DOMException("The file is gone", "NotFoundError")),
    fileHandle("orders.dbts.json"),
  ]);
  expect(toast.error).toHaveBeenCalledExactlyOnceWith("The file could not be opened", {
    description: "The file is gone",
  });
  expect(opened.map(({ file }) => file.name)).toEqual(["orders.dbts.json"]);
});
