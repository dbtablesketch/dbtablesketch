// The link to a proposal (PR-02.3).
import { expect, test } from "vitest";

import { newObjectId } from "#lib/core";

import { isProposalId, takeAskedProposal } from "./proposal-address.ts";

const diagramAddress = "https://example.test/app/d/shop";

test("PR-02.3 the link names the proposal, which the editor takes off it", () => {
  const proposalId = newObjectId();
  const taken = takeAskedProposal(`${diagramAddress}?proposal=${proposalId}`);
  expect(taken?.asked).toBe(proposalId);
  expect(taken?.address.href).toBe(diagramAddress);
});

test("PR-02.3 the rest of the address stays, and one without a proposal asks for nothing", () => {
  const taken = takeAskedProposal(`${diagramAddress}?table=orders&proposal=x&discussion=y`);
  expect(taken?.address.search).toBe("?table=orders&discussion=y");
  expect(takeAskedProposal(`${diagramAddress}?discussion=y`)).toBeNull();
});

test("PR-02.3 only a UUID can be the id of a proposal", () => {
  const proposalId = newObjectId();
  expect(isProposalId(proposalId)).toBe(true);
  for (const text of ["", "x", `${proposalId}/apply`, ` ${proposalId}`, "../../auth/session"]) {
    expect(isProposalId(text)).toBe(false);
  }
});
