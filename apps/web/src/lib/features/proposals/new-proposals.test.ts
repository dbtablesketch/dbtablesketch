import { expect, test } from "vitest";

import { NewProposals } from "./new-proposals.ts";
import type { ProposalListView } from "./proposal.ts";
import { raihan, timeAfter } from "./proposals-under-test.ts";

/** The open list with one proposal for each number, sent that many minutes after the start. */
const listOf = (...numbers: number[]): ProposalListView => ({
  kind: "ready",
  hasMore: false,
  proposals: numbers.map((number) => ({
    id: `proposal-${number}`,
    title: `Change ${number}`,
    message: null,
    state: "open",
    sentBy: raihan,
    sentThrough: "api",
    createdAt: timeAfter(number * 60_000),
    expiresAt: timeAfter(number * 60_000 + 1_000_000_000),
    closedAt: null,
    closedBy: null,
    declineReason: null,
    appliedVersionId: null,
  })),
});

test("PR-02.5 a proposal that is sent while the list shows is told once", () => {
  const newProposals = new NewProposals();
  expect(newProposals.take("open", { kind: "loading" })).toBeNull();
  expect(newProposals.take("open", listOf(2, 1))).toBeNull();
  expect(newProposals.take("open", listOf(3, 2, 1))).toBe("New proposal: Change 3");
  expect(newProposals.take("open", listOf(3, 2, 1))).toBeNull();
  expect(newProposals.take("open", listOf(6, 5, 4, 3, 2, 1))).toBe("3 new proposals");
});

test("PR-02.5 the first one of an empty list is told", () => {
  const newProposals = new NewProposals();
  expect(newProposals.take("open", listOf())).toBeNull();
  expect(newProposals.take("open", listOf(1))).toBe("New proposal: Change 1");
});

test("PR-02.5 older ones, one that comes back and the closed list are not told", () => {
  const newProposals = new NewProposals();
  newProposals.take("open", listOf(5, 4));
  // Show more, and one that somebody reopened.
  expect(newProposals.take("open", listOf(5, 4, 3, 2))).toBeNull();
  // The newest one is decided about, and the ones before it are no news.
  expect(newProposals.take("open", listOf(4, 3, 2))).toBeNull();
  expect(newProposals.take("open", listOf(4, 3, 2, 1))).toBeNull();
  expect(newProposals.take("closed", listOf(9))).toBeNull();
  expect(newProposals.take("open", { kind: "loading" })).toBeNull();
  expect(newProposals.take("open", listOf(8, 4))).toBeNull();
});
