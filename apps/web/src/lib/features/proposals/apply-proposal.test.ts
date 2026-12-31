// Applying in every order in which the change, the answer and a lost connection can come (PR-04.3, PR-04.4).
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { longestWaitForChange, ProposalApplier, whenCome } from "./apply-proposal.ts";
import {
  noConnection,
  PretendEditor,
  PretendServer,
  raihan,
  shibbir,
  startTime,
} from "./proposals-under-test.ts";

beforeEach(() => {
  vi.useFakeTimers({ now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
});

function startApplier() {
  const server = new PretendServer();
  const proposal = server.find(server.send({ title: "Add tags" }));
  const requests = server.requestsOf(shibbir);
  const applyProposal = vi.fn(requests.applyProposal);
  const editor = new PretendEditor();
  const reopen = vi.fn();
  const applier = new ProposalApplier({ applyProposal, userId: shibbir.id, editor, reopen });
  const sentBatchIds = () => applyProposal.mock.calls.map(([, { batchId }]) => batchId);
  return { server, proposal, requests, applyProposal, editor, reopen, applier, sentBatchIds };
}

test("PR-04.4 the change is expected before the server is asked, and can come before the answer", async () => {
  const { proposal, requests, applyProposal, editor, applier } = startApplier();
  applyProposal.mockImplementationOnce(async (proposalId, application) => {
    expect(editor.expected.get(application.batchId)?.label).toBe("Apply proposal Add tags");
    editor.bring(application.batchId, 5);
    return requests.applyProposal(proposalId, application);
  });
  const applied = await applier.apply(proposal, "seen");
  await applied.hasCome;
  expect(editor.steps).toMatchObject([{ undoStep: 5, label: "Apply proposal Add tags" }]);
});

test("PR-04.4 it can come after the answer, and is not waited for without end", async () => {
  const { proposal, editor, applier, sentBatchIds } = startApplier();
  const applied = await applier.apply(proposal, "seen");
  const isThere = vi.fn();
  void whenCome(applied).then(isThere);
  await vi.advanceTimersByTimeAsync(longestWaitForChange - 1);
  expect(isThere).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(isThere).toHaveBeenCalledOnce();
  // One that comes later is a step all the same.
  editor.bring(sentBatchIds()[0]!, 5);
  expect(editor.steps).toHaveLength(1);
});

test("PR-04.4 after a refusal the change is not expected any more, and the next try is a new one", async () => {
  const { proposal, applyProposal, editor, applier, sentBatchIds } = startApplier();
  const outdated = { code: "review_outdated", message: "Look again.", status: 409 };
  applyProposal.mockRejectedValueOnce(new AuthRequestError(outdated));
  await expect(applier.apply(proposal, "seen")).rejects.toThrow("Look again.");
  expect(editor.expected.size).toBe(0);
  await applier.apply(proposal, "seen again");
  const [first, second] = sentBatchIds();
  expect(second).not.toBe(first);
  expect([...editor.expected.keys()]).toEqual([second]);
});

test("PR-04.4 after a lost answer the same change is sent again, which the server makes once", async () => {
  const { server, proposal, requests, applyProposal, editor, applier, sentBatchIds } =
    startApplier();
  applyProposal.mockImplementationOnce(async (proposalId, application) => {
    await requests.applyProposal(proposalId, application);
    throw noConnection();
  });
  await expect(applier.apply(proposal, "seen")).rejects.toThrow("No connection.");
  expect(editor.expected.size).toBe(1);
  // The server says that it is applied, by the same person.
  const applied = await applier.apply(proposal, "seen");
  const [first, second] = sentBatchIds();
  expect(second).toBe(first);
  editor.bring(first!, 5);
  await applied.hasCome;
  expect(editor.steps).toHaveLength(1);
  expect(server.find(proposal.id).state).toBe("applied");
});

test("PR-04.4 one that was opened again after a lost answer is applied as a new change", async () => {
  const { server, proposal, requests, applyProposal, editor, applier, sentBatchIds } =
    startApplier();
  applyProposal.mockImplementationOnce(async (proposalId, application) => {
    await requests.applyProposal(proposalId, application);
    throw noConnection();
  });
  await expect(applier.apply(proposal, "seen")).rejects.toThrow("No connection.");
  editor.bring(sentBatchIds()[0]!, 5);
  // Undone and opened again, by whomever: nobody told this tab that it had been applied.
  vi.setSystemTime(startTime.getTime() + 60_000);
  await server.requestsOf(raihan).reopenProposal(proposal.id);
  const applied = await applier.apply(server.find(proposal.id), "seen");
  const [first, second] = sentBatchIds();
  expect(second).not.toBe(first);
  editor.bring(second!, 7);
  await applied.hasCome;
  expect(editor.steps.map(({ undoStep }) => undoStep)).toEqual([5, 7]);
});

test("PR-04.4 when somebody else was faster after a lost request, nothing is expected", async () => {
  const { server, proposal, applyProposal, editor, applier } = startApplier();
  applyProposal.mockRejectedValueOnce(noConnection());
  await expect(applier.apply(proposal, "seen")).rejects.toThrow("No connection.");
  const application = { batchId: "", digest: "" };
  await server.requestsOf(raihan).applyProposal(proposal.id, application);
  await expect(applier.apply(proposal, "seen")).rejects.toThrow("not open any more");
  expect(editor.expected.size).toBe(0);
});

test("PR-04.4 its undo offers to reopen it", async () => {
  const { proposal, editor, reopen, applier, sentBatchIds } = startApplier();
  await applier.apply(proposal, "seen");
  editor.bring(sentBatchIds()[0]!, 5);
  const { offerAfterUndo } = editor.steps[0]!.note;
  expect(offerAfterUndo.label).toBe("Reopen proposal");
  expect(reopen).not.toHaveBeenCalled();
  offerAfterUndo.run();
  expect(reopen).toHaveBeenCalledExactlyOnceWith(proposal);
});
