// What a covered part of the page shows waits until it is uncovered (PR-03.7).
import { expect, test, vi } from "vitest";

import { heldWhile } from "./held-while.svelte.ts";

function countTables(isCoveredAtFirst: boolean) {
  const page = $state({ isCovered: isCoveredAtFirst, tableCount: 1 });
  const read = vi.fn(() => `${page.tableCount} tables`);
  return { page, read, shown: heldWhile(() => page.isCovered, read) };
}

test("PR-03.7 nothing is worked out while it is covered, and the newest state once it is not", () => {
  const { page, read, shown } = countTables(false);
  expect(shown.current).toBe("1 tables");
  page.isCovered = true;
  read.mockClear();
  for (const tableCount of [2, 3, 4]) {
    page.tableCount = tableCount;
    expect(shown.current).toBe("1 tables");
  }
  expect(read).not.toHaveBeenCalled();
  page.isCovered = false;
  expect(shown.current).toBe("4 tables");
  page.tableCount = 5;
  expect(shown.current).toBe("5 tables");
});

test("PR-03.7 what is covered from the start is worked out once", () => {
  const { shown } = countTables(true);
  expect(shown.current).toBe("1 tables");
});
