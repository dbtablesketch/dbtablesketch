// What the others are told when somebody applied a proposal (PR-04.3).
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("@dbtablesketch/ui/components/ui/sonner/index.js", () => ({ toast: vi.fn() }));

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { PretendServer, raihan, shibbir } from "./proposals-under-test.ts";
import { tellAppliedProposal } from "./tell-applied-proposal.ts";

beforeEach(() => {
  vi.clearAllMocks();
});

async function startWithApplied() {
  const server = new PretendServer();
  const proposalId = server.send({ title: "Add <b>tags</b>" });
  await server.requestsOf(raihan).applyProposal(proposalId, { batchId: "", digest: "" });
  const news = { proposal_id: proposalId, user_name: raihan.name };
  return { server, news, requests: server.requestsOf(shibbir) };
}

test("PR-04.3 the others are told who applied which proposal", async () => {
  const { news, requests } = await startWithApplied();
  await tellAppliedProposal(news, shibbir.id, requests);
  expect(toast).toHaveBeenCalledExactlyOnceWith(
    "Raihan applied the proposal Add <b>tags</b>.",
    expect.anything(),
  );
  await tellAppliedProposal({ ...news, user_name: " " }, shibbir.id, requests);
  expect(toast).toHaveBeenLastCalledWith(
    "Somebody applied the proposal Add <b>tags</b>.",
    expect.anything(),
  );
});

test("PR-04.3 who applied it is told nothing, nor is anybody of one that is gone or open again", async () => {
  const { server, news, requests } = await startWithApplied();
  await tellAppliedProposal(news, raihan.id, requests);
  await server.requestsOf(raihan).reopenProposal(news.proposal_id);
  await tellAppliedProposal(news, shibbir.id, requests);
  await server.requestsOf(raihan).deleteProposal(news.proposal_id);
  await tellAppliedProposal(news, shibbir.id, requests);
  expect(toast).not.toHaveBeenCalled();
});
