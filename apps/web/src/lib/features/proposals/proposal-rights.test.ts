import { expect, test } from "vitest";

import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { canDecide, canDeleteProposal } from "./proposal-rights.ts";

const own = { sentBy: { id: "shibbir", name: "Shibbir" } };
const anothers = { sentBy: { id: "raihan", name: "Raihan" } };
const ofDeletedAccount = { sentBy: null };

test("PR-07.4 view only reads, comment deletes its own, and edit and admin decide and delete", () => {
  const rightsWith = (level: AccessLevel) => {
    const reader = { userId: "shibbir", level };
    return [
      canDecide(reader),
      ...[own, anothers, ofDeletedAccount].map((proposal) => canDeleteProposal(reader, proposal)),
    ];
  };
  expect(rightsWith("view")).toEqual([false, false, false, false]);
  expect(rightsWith("comment")).toEqual([false, true, false, false]);
  expect(rightsWith("edit")).toEqual([true, true, true, true]);
  expect(rightsWith("admin")).toEqual([true, true, true, true]);
});
