// One editing tab per diagram (PG-08.6), over Web Locks that all tabs of a test share.
import { describe, expect, test } from "vitest";

import { TabLock, type TabLockBrowser } from "./tab-lock.ts";

/** Web Locks for `ifAvailable`, the one way a tab asks for the lock by itself. */
function sharedLocks(): TabLockBrowser {
  const heldNames = new Set<string>();
  const request = async (
    name: string,
    _options: LockOptions,
    hold: (lock: Lock | null) => Promise<void> | undefined,
  ): Promise<void> => {
    await Promise.resolve();
    if (heldNames.has(name)) {
      await hold(null);
      return;
    }
    heldNames.add(name);
    await hold({ name, mode: "exclusive" });
    heldNames.delete(name);
  };
  return {
    locks: { request } as unknown as LockManager,
    createChannel: () => undefined,
  };
}

describe("TabLock", () => {
  test("PG-08.3 PG-08.6 a tab that starts again keeps its own lock, and a second tab still has none", async () => {
    const browser = sharedLocks();
    const firstTab = new TabLock("blog", () => undefined, browser);
    // The second call can come before the first was answered.
    expect(await Promise.all([firstTab.start(), firstTab.start()])).toEqual([true, true]);
    expect(await firstTab.start()).toBe(true);

    const secondTab = new TabLock("blog", () => undefined, browser);
    expect(await secondTab.start()).toBe(false);
    firstTab.close();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await secondTab.start()).toBe(true);
  });
});
