import { describe, expect, test, vi } from "vitest";

import { nextTask } from "./next-task.ts";
import { WaitingWork } from "./waiting-work.ts";

describe("WaitingWork", () => {
  test("runs each step in a task of its own", async () => {
    const work = new WaitingWork();
    const done: string[] = [];
    void work.start(
      () => done.push("build"),
      () => done.push("show"),
    );
    expect(done).toEqual([]);
    await nextTask();
    expect(done).toEqual(["build"]);
    await nextTask();
    expect(done).toEqual(["build", "show"]);
  });

  test("a newer start drops what an older one still waits with, and a step may start anew", async () => {
    const work = new WaitingWork();
    const done: string[] = [];
    void work.start(
      () => done.push("older build"),
      () => done.push("older show"),
    );
    await nextTask();
    void work.start(() => {
      done.push("newer build");
      void work.start(() => done.push("newer show"));
    });
    await nextTask();
    await nextTask();
    await nextTask();
    expect(done).toEqual(["older build", "newer build", "newer show"]);
  });

  test("nothing runs once it is dropped", async () => {
    const work = new WaitingWork();
    const step = vi.fn();
    void work.start(step);
    work.drop();
    await nextTask();
    await nextTask();
    await nextTask();
    expect(step).not.toHaveBeenCalled();
  });
});
