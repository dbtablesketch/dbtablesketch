// DR-08.7: SQL Server takes a foreign key's action only while each change reaches a table in one way.
// The Rust core has the same cases (crates/dbtablesketch-core/src/export/cascade_paths.rs).
import { expect, test } from "vitest";

import { CascadePaths } from "./cascade-paths";

test.each<[string, [string, string][], boolean[]]>([
  ["a table that points to itself", [["posts", "posts"]], [false]],
  [
    "a second foreign key between two tables",
    [
      ["users", "posts"],
      ["users", "posts"],
    ],
    [true, false],
  ],
  [
    "a long way round",
    [
      ["projects", "tasks"],
      ["projects", "labels"],
      ["tasks", "task_labels"],
      ["labels", "task_labels"],
    ],
    [true, true, true, false],
  ],
  [
    "a circle",
    [
      ["a", "b"],
      ["b", "c"],
      ["c", "a"],
    ],
    [true, true, false],
  ],
  [
    "two tables that lead to a third, each in one way",
    [
      ["users", "comments"],
      ["posts", "comments"],
      ["comments", "likes"],
    ],
    [true, true, true],
  ],
  [
    "a way that a later one joins from above",
    [
      ["b", "d"],
      ["a", "b"],
      ["a", "d"],
    ],
    [true, true, false],
  ],
])("DR-08.7 %s", (_name, ways, kept) => {
  const paths = new CascadePaths();
  expect(ways.map(([from, to]) => paths.add(from, to))).toEqual(kept);
});
