// The state behind the Proposals panel, on a pretend server that a second person uses too (PR-02.1,
// PR-04.7).
import { flushSync } from "svelte";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { ReviewOutdatedError } from "#lib/features/change-review/review-outdated-error.ts";
import type { ProposalRequests } from "#lib/server-api/proposals-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { longestWaitForChange } from "./apply-proposal.ts";
import type { Proposal } from "./proposal.ts";
import { ProposalsState, type ProposalsPorts } from "./proposals-state.svelte.ts";
import {
  holdBack,
  noConnection,
  PretendEditor,
  PretendServer,
  raihan,
  shibbir,
  startTime,
  timeAfter,
} from "./proposals-under-test.ts";

beforeEach(() => {
  vi.useFakeTimers({ now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
});

/** Shibbir's panel; every request of theirs is a spy that goes on to the server. */
function startPanel() {
  const server = new PretendServer();
  const requests = server.requestsOf(shibbir);
  for (const name of Object.keys(requests) as (keyof ProposalRequests)[]) {
    vi.spyOn(requests, name);
  }
  const reach = { canRead: true, canDecide: true };
  /** The review: it stays open until its signal ends. */
  const showReview = vi.fn<ProposalsPorts["showReview"]>(
    ({ signal }) => new Promise((resolve) => signal.addEventListener("abort", () => resolve(null))),
  );
  const editor = new PretendEditor();
  editor.comesAtOnce = true;
  const tell = vi.fn<(text: string) => void>();
  const panel = new ProposalsState({
    requests,
    userId: shibbir.id,
    canRead: () => reach.canRead,
    canDecide: () => reach.canDecide,
    showReview,
    applyingEditor: editor,
    versionAddress: (versionId) => `/versions/${versionId}`,
    tell,
    unexpectedAnswer: "Odd answer.",
  });
  const raihansRequests = server.requestsOf(raihan);
  return { server, requests, raihansRequests, reach, panel, showReview, editor, tell };
}

/** What is on its way comes in. */
const settle = () => vi.advanceTimersByTimeAsync(0);

const listedIds = ({ list }: ProposalsState): string[] =>
  list.kind === "ready" ? list.proposals.map(({ id }) => id) : [];

function openedProposal({ opened }: ProposalsState): Proposal {
  if (opened?.kind !== "ready") {
    throw new Error(`the proposal is not there: ${opened?.kind ?? "none is open"}`);
  }
  return opened.proposal;
}

/** A panel with one open proposal, opened. */
async function startWithOpened() {
  const started = startPanel();
  const proposalId = started.server.send();
  await started.panel.load();
  started.panel.open(proposalId);
  await settle();
  return { ...started, proposalId };
}

describe("the two lists", () => {
  test("PR-02.1 each list has its proposals, the newest first", async () => {
    const { server, panel } = startPanel();
    const older = server.send();
    const declined = server.send({ state: "declined", closedAt: timeAfter(0), closedBy: raihan });
    const newer = server.send();
    expect(panel.list.kind).toBe("loading");
    await panel.load();
    expect(listedIds(panel)).toEqual([newer, older]);
    expect(panel.openCount.value).toBe(2);
    panel.showListOf("closed");
    expect(panel.list.kind).toBe("loading");
    await settle();
    expect(listedIds(panel)).toEqual([declined]);
    expect(panel.openCount.value).toBe(2);
  });

  test("PR-02.1 50 come at a time, and reading again keeps the list as long as it was", async () => {
    const { server, requests, panel } = startPanel();
    const sentIds = Array.from({ length: 120 }, () => server.send()).toReversed();
    await panel.load();
    expect(listedIds(panel)).toEqual(sentIds.slice(0, 50));
    expect(panel.list).toMatchObject({ hasMore: true });
    await panel.showMore();
    expect(listedIds(panel)).toEqual(sentIds.slice(0, 100));
    const newest = server.send();
    await panel.load();
    expect(listedIds(panel)).toEqual([newest, ...sentIds.slice(0, 99)]);
    await panel.showMore();
    expect(listedIds(panel)).toEqual([newest, ...sentIds]);
    expect(panel.list).toMatchObject({ hasMore: false });
    vi.mocked(requests.listProposals).mockClear();
    await panel.showMore();
    expect(requests.listProposals).not.toHaveBeenCalled();
  });

  test("PR-02.1 a next page that does not come is asked for again", async () => {
    const { server, requests, panel } = startPanel();
    Array.from({ length: 60 }, () => server.send());
    await panel.load();
    vi.mocked(requests.listProposals).mockRejectedValueOnce(noConnection());
    await panel.showMore();
    expect(panel.moreProblem).toBe("No connection.");
    expect(panel.isReadingMore).toBe(false);
    expect(listedIds(panel)).toHaveLength(50);
    await panel.showMore();
    expect(panel.moreProblem).toBeNull();
    expect(listedIds(panel)).toHaveLength(60);
  });

  test("PR-02.1 none at all is told apart from none that is open", async () => {
    const { server, requests, panel } = startPanel();
    await panel.load();
    expect(panel.list).toMatchObject({ kind: "ready", proposals: [] });
    expect(panel.hasNone).toBe(true);
    server.send({ state: "declined" });
    await panel.load();
    expect(panel.hasNone).toBe(false);
    server.proposals = [];
    panel.showListOf("closed");
    await settle();
    expect(panel.hasNone).toBe(true);
    // Nobody can tell without the closed list.
    panel.showListOf("open");
    const { listProposals } = server.requestsOf(shibbir);
    vi.mocked(requests.listProposals).mockImplementation((listName, after) =>
      listName === "closed" ? Promise.reject(noConnection()) : listProposals(listName, after),
    );
    await panel.load();
    expect(panel.list.kind).toBe("ready");
    expect(panel.hasNone).toBe(false);
  });

  test("PR-02.1 a list that fails says why, and one that was there stays", async () => {
    const { server, requests, panel } = startPanel();
    const proposalId = server.send();
    vi.mocked(requests.listProposals).mockRejectedValueOnce(noConnection());
    await panel.load();
    expect(panel.list).toEqual({ kind: "failed", problem: "No connection." });
    panel.readAgain();
    expect(panel.list.kind).toBe("loading");
    await settle();
    expect(listedIds(panel)).toEqual([proposalId]);
    expect(panel.listProblem).toBeNull();
    vi.mocked(requests.listProposals).mockRejectedValueOnce(noConnection());
    await panel.load();
    expect(listedIds(panel)).toEqual([proposalId]);
    expect(panel.listProblem).toBe("No connection.");
    panel.readAgain();
    await settle();
    expect(panel.listProblem).toBeNull();
  });

  test("PR-02.1 the answer to a list that was left does not show", async () => {
    const { server, requests, panel } = startPanel();
    server.send();
    const closedId = server.send({ state: "declined" });
    const { letGo } = holdBack(requests, "listProposals");
    void panel.load();
    panel.showListOf("closed");
    await settle();
    letGo();
    await settle();
    expect(listedIds(panel)).toEqual([closedId]);
  });

  test("PR-02.1 asked for again and again, the list still shows, and is read once more", async () => {
    const { server, requests, panel } = startPanel();
    const first = server.send();
    const { letGo } = holdBack(requests, "listProposals");
    void panel.load();
    await settle();
    const second = server.send();
    void panel.load();
    void panel.load();
    letGo();
    await settle();
    expect(listedIds(panel)).toEqual([second, first]);
  });
});

describe("the number of open proposals", () => {
  test("PR-02.1 one that expires is not counted from that second on", async () => {
    const { server, panel } = startPanel();
    server.send({ expiresAt: timeAfter(5_000) });
    server.send();
    await panel.load();
    const stopFollowing = $effect.root(() => panel.openCount.followTime());
    // Else it begins to follow only once the clock was set forward.
    flushSync();
    await vi.advanceTimersByTimeAsync(4_000);
    expect(panel.openCount.value).toBe(2);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(panel.openCount.value).toBe(1);
    // The server does not count it any more either.
    panel.showListOf("closed");
    await settle();
    expect(panel.openCount.value).toBe(1);
    stopFollowing();
  });

  test("PR-02.1 a decision changes it before the list was read again", async () => {
    const { requests, panel } = await startWithOpened();
    const { letGo } = holdBack(requests, "listProposals");
    expect(await panel.decline(null)).toBeNull();
    expect(panel.openCount.value).toBe(0);
    letGo();
    await settle();
    expect(panel.openCount.value).toBe(0);
    expect(await panel.reopen()).toBeNull();
    await settle();
    expect(panel.openCount.value).toBe(1);
  });
});

describe("one proposal", () => {
  test("PR-02.1 one from the list shows at once, and as the server has it a moment later", async () => {
    const { server, panel } = startPanel();
    const proposalId = server.send();
    await panel.load();
    await server.requestsOf(raihan).declineProposal(proposalId, "Not now.");
    panel.open(proposalId);
    expect(openedProposal(panel).state).toBe("open");
    await settle();
    expect(openedProposal(panel)).toMatchObject({ state: "declined", declineReason: "Not now." });
    panel.goToList();
    expect(panel.opened).toBeNull();
  });

  test("PR-02.1 one from a link is read, and a failure can be tried again", async () => {
    const { server, requests, panel } = startPanel();
    const proposalId = server.send();
    vi.mocked(requests.readProposal).mockRejectedValueOnce(noConnection());
    panel.open(proposalId);
    expect(panel.opened).toEqual({ kind: "loading", id: proposalId });
    await settle();
    expect(panel.opened).toEqual({ kind: "failed", id: proposalId, problem: "No connection." });
    panel.readAgain();
    await settle();
    expect(openedProposal(panel).id).toBe(proposalId);
  });

  test("PR-02.1 one that is not there is gone", async () => {
    const { panel } = startPanel();
    panel.open("unknown");
    await settle();
    expect(panel.opened).toEqual({ kind: "gone", id: "unknown" });
  });

  test("PR-02.1 the answer about one that was left does not show", async () => {
    const { server, requests, panel } = startPanel();
    const [first, second] = [server.send(), server.send()];
    const { letGo } = holdBack(requests, "readProposal");
    panel.open(first);
    panel.open(second);
    await settle();
    letGo();
    await settle();
    expect(openedProposal(panel).id).toBe(second);
  });
});

describe("decisions", () => {
  test("PR-04.7 a decision is sent once, and the head and the list follow it", async () => {
    const { requests, panel, proposalId } = await startWithOpened();
    expect(await panel.decline("Not now.")).toBeNull();
    expect(requests.declineProposal).toHaveBeenCalledExactlyOnceWith(proposalId, "Not now.");
    expect(openedProposal(panel)).toMatchObject({ state: "declined", closedBy: shibbir });
    await settle();
    expect(listedIds(panel)).toEqual([]);
    expect(await panel.reopen()).toBeNull();
    expect(openedProposal(panel)).toMatchObject({ state: "open", closedBy: null });
    await settle();
    expect(listedIds(panel)).toEqual([proposalId]);
    expect(await panel.delete()).toBeNull();
    expect(panel.opened).toBeNull();
    expect(listedIds(panel)).toEqual([]);
  });

  test("PR-04.7 somebody who was faster is named, with what they did", async () => {
    const { panel, proposalId, raihansRequests } = await startWithOpened();
    await raihansRequests.declineProposal(proposalId, "We need them.");
    expect(await panel.decline("Not now.")).toBe("Raihan has already declined this proposal.");
    expect(openedProposal(panel)).toMatchObject({ state: "declined", closedBy: raihan });
    expect(panel.openCount.value).toBe(0);
    await settle();
    // The refusal does not have the reason, so it was read.
    expect(openedProposal(panel).declineReason).toBe("We need them.");
    expect(listedIds(panel)).toEqual([]);
  });

  test("PR-04.7 one that somebody applied, and one that expired, say so", async () => {
    const applied = await startWithOpened();
    await applied.raihansRequests.applyProposal(applied.proposalId, { batchId: "", digest: "" });
    expect(await applied.panel.decline(null)).toBe("Raihan has already applied this proposal.");
    const expired = await startWithOpened();
    expired.server.find(expired.proposalId).expiresAt = timeAfter(0);
    expect(await expired.panel.decline(null)).toBe("This proposal has expired.");
    expect(openedProposal(expired.panel).state).toBe("expired");
  });

  test("PR-04.7 one that somebody deleted is gone, and deleting it is done", async () => {
    for (const decision of ["decline", "reopen"] as const) {
      const { panel, proposalId, raihansRequests } = await startWithOpened();
      await raihansRequests.deleteProposal(proposalId);
      expect(await panel[decision](null)).toBe("This proposal does not exist anymore.");
      expect(panel.opened).toEqual({ kind: "gone", id: proposalId });
      expect(listedIds(panel)).toEqual([]);
    }
    const { panel, proposalId, raihansRequests } = await startWithOpened();
    await raihansRequests.deleteProposal(proposalId);
    expect(await panel.delete()).toBeNull();
    expect(panel.opened).toBeNull();
  });

  test("PR-04.7 a decision whose answer was lost is read, not sent again", async () => {
    const { server, requests, panel, proposalId } = await startWithOpened();
    const stored = server.requestsOf(shibbir);
    vi.mocked(requests.declineProposal).mockImplementationOnce(async (...sent) => {
      await stored.declineProposal(...sent);
      throw noConnection();
    });
    expect(await panel.decline("Not now.")).toBeNull();
    expect(requests.declineProposal).toHaveBeenCalledOnce();
    expect(openedProposal(panel)).toMatchObject({ state: "declined", declineReason: "Not now." });
    vi.mocked(requests.reopenProposal).mockImplementationOnce(async (id) => {
      await stored.reopenProposal(id);
      throw noConnection();
    });
    expect(await panel.reopen()).toBeNull();
    expect(openedProposal(panel).state).toBe("open");
    vi.mocked(requests.deleteProposal).mockImplementationOnce(async (id) => {
      await stored.deleteProposal(id);
      throw noConnection();
    });
    expect(await panel.delete()).toBeNull();
    expect(requests.deleteProposal).toHaveBeenCalledExactlyOnceWith(proposalId);
    expect(panel.opened).toBeNull();
  });

  test("PR-04.7 a decision that never came to the server says so, and nothing is sent again", async () => {
    const { server, requests, panel, proposalId } = await startWithOpened();
    vi.mocked(requests.declineProposal).mockRejectedValueOnce(noConnection());
    expect(await panel.decline(null)).toBe("No connection.");
    vi.mocked(requests.declineProposal).mockRejectedValueOnce(noConnection());
    vi.mocked(requests.readProposal).mockRejectedValueOnce(noConnection());
    expect(await panel.decline(null)).toBe("No connection.");
    expect(requests.declineProposal).toHaveBeenCalledTimes(2);
    expect(server.find(proposalId).state).toBe("open");
    expect(openedProposal(panel).state).toBe("open");
  });

  test("PR-04.7 after a lost answer it shows when somebody else was faster", async () => {
    const { requests, panel, proposalId, raihansRequests } = await startWithOpened();
    await raihansRequests.declineProposal(proposalId, null);
    vi.mocked(requests.declineProposal).mockRejectedValueOnce(noConnection());
    expect(await panel.decline(null)).toBe("Raihan has already declined this proposal.");
    expect(openedProposal(panel).closedBy).toEqual(raihan);
  });

  test("PR-04.7 one decision at a time", async () => {
    const { requests, panel } = await startWithOpened();
    const { letGo } = holdBack(requests, "declineProposal");
    const first = panel.decline(null);
    expect(await panel.delete()).toMatch(/still on its way/);
    expect(requests.deleteProposal).not.toHaveBeenCalled();
    letGo();
    expect(await first).toBeNull();
  });

  test("PR-04.7 a refusal is told in the server's words and changes nothing", async () => {
    const { requests, panel } = await startWithOpened();
    const forbidden = { code: "forbidden", message: "You cannot do this.", status: 403 };
    vi.mocked(requests.declineProposal).mockRejectedValueOnce(new AuthRequestError(forbidden));
    vi.mocked(requests.readProposal).mockClear();
    expect(await panel.decline(null)).toBe("You cannot do this.");
    expect(requests.readProposal).not.toHaveBeenCalled();
    expect(openedProposal(panel).state).toBe("open");
  });
});

test("PR-02.1 out of reach nothing is asked, and what was on its way does not show", async () => {
  const { server, requests, reach, panel, proposalId } = await startWithOpened();
  const { letGo } = holdBack(requests, "listProposals");
  void panel.load();
  await settle();
  server.send();
  reach.canRead = false;
  letGo();
  await settle();
  expect(listedIds(panel)).toEqual([proposalId]);
  vi.mocked(requests.readProposal).mockClear();
  await panel.load();
  await panel.showMore();
  expect(await panel.decline(null)).toMatch(/no longer be reached/);
  expect(requests.readProposal).not.toHaveBeenCalled();
  expect(requests.declineProposal).not.toHaveBeenCalled();
});

describe("the review of the opened proposal", () => {
  test("PR-03.6 it opens with the stored changes, and closing it leaves the proposal open", async () => {
    const { panel, requests, showReview, proposalId } = await startWithOpened();
    vi.mocked(requests.readProposal).mockClear();
    const review = panel.review();
    await settle();
    expect(requests.readProposal).not.toHaveBeenCalled();
    expect(panel.reviewedId).toBe(proposalId);
    expect(showReview.mock.lastCall?.[0].patch.ops).toEqual([]);
    panel.endReview();
    await review;
    expect(panel.reviewedId).toBeNull();
    expect(panel.reviewProblem).toBeNull();
    expect(openedProposal(panel).state).toBe("open");
    for (const name of ["applyProposal", "declineProposal", "reopenProposal"] as const) {
      expect(requests[name]).not.toHaveBeenCalled();
    }
  });

  test("PR-03.6 why nothing was shown is said at the proposal, until another one is opened", async () => {
    const { server, panel, showReview } = await startWithOpened();
    showReview.mockResolvedValueOnce("Other changes are being reviewed.");
    await panel.review();
    expect(panel.reviewProblem).toBe("Other changes are being reviewed.");
    panel.open(server.send());
    expect(panel.reviewProblem).toBeNull();
  });

  test("PR-03.6 changes that cannot be read are asked for once more, then it says so", async () => {
    const { requests, panel, server, showReview } = startPanel();
    const proposalId = server.send();
    await panel.load();
    vi.mocked(requests.readProposal).mockRejectedValue(noConnection());
    panel.open(proposalId);
    await panel.review();
    expect(requests.readProposal).toHaveBeenCalledTimes(2);
    expect(showReview).not.toHaveBeenCalled();
    expect(panel.reviewProblem).toBe("The changes of this proposal could not be loaded.");
  });

  test("PR-02.2 one that somebody deletes closes its review", async () => {
    const { panel, raihansRequests, showReview, proposalId } = await startWithOpened();
    void panel.review();
    await settle();
    await raihansRequests.deleteProposal(proposalId);
    await panel.load();
    await settle();
    expect(showReview.mock.lastCall?.[0].signal.aborted).toBe(true);
    expect(panel.reviewedId).toBeNull();
    expect(panel.opened).toMatchObject({ kind: "gone" });
  });

  test("PR-07.4 Apply is offered for an open one alone, to who may decide", async () => {
    const { panel, reach, showReview } = await startWithOpened();
    void panel.review();
    await settle();
    const { isApplyOffered } = showReview.mock.lastCall![0];
    expect(isApplyOffered()).toBe(true);
    reach.canDecide = false;
    expect(isApplyOffered()).toBe(false);
    reach.canDecide = true;
    await panel.decline(null);
    expect(isApplyOffered()).toBe(false);
    await panel.reopen();
    expect(isApplyOffered()).toBe(true);
  });

  test("PR-05.4 Apply sends the digest of what was seen, and says why when it was not taken", async () => {
    const { panel, requests, showReview, server, proposalId } = await startWithOpened();
    void panel.review();
    await settle();
    const { apply } = showReview.mock.lastCall![0];
    const outdated = { code: "review_outdated", message: "Look at it again.", status: 409 };
    vi.mocked(requests.applyProposal).mockRejectedValueOnce(new AuthRequestError(outdated));
    const refusal = await apply("seen").catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(ReviewOutdatedError);
    expect(refusal).toMatchObject({ message: "Look at it again." });
    expect(server.find(proposalId).state).toBe("open");
    await apply("seen again");
    expect(requests.applyProposal).toHaveBeenLastCalledWith(proposalId, {
      batchId: expect.any(String),
      digest: "seen again",
    });
    await settle();
    expect(openedProposal(panel)).toMatchObject({ state: "applied", closedBy: shibbir });
  });

  test("PR-04.3 nothing is applied before the server has the changes made here", async () => {
    const { panel, requests, showReview, editor } = await startWithOpened();
    void panel.review();
    await settle();
    editor.isStored = false;
    const { apply } = showReview.mock.lastCall![0];
    await expect(apply("seen")).rejects.toThrow("have not reached the server yet");
    expect(requests.applyProposal).not.toHaveBeenCalled();
    editor.isStored = true;
    await apply("seen");
    expect(requests.applyProposal).toHaveBeenCalledTimes(1);
  });

  test("PR-04.4 one that was applied after a lost answer is told once its change is there", async () => {
    const { panel, requests, showReview, editor } = await startWithOpened();
    editor.comesAtOnce = false;
    void panel.review();
    await settle();
    const send = vi.mocked(requests.applyProposal).getMockImplementation()!;
    vi.mocked(requests.applyProposal).mockImplementationOnce(async (...sent) => {
      await send(...sent);
      throw noConnection();
    });
    const applied = vi.fn();
    void showReview.mock.lastCall![0].apply("seen").then(applied);
    await settle();
    expect(openedProposal(panel).state).toBe("applied");
    expect(applied).not.toHaveBeenCalled();
    const { batchId } = vi.mocked(requests.applyProposal).mock.lastCall![1];
    editor.bring(batchId, 3);
    await settle();
    expect(applied).toHaveBeenCalledOnce();
    expect(requests.applyProposal).toHaveBeenCalledTimes(1);
  });

  test("PR-04.4 the undo offers to reopen it, also while another one is open", async () => {
    const { server, panel, requests, showReview, editor, tell, proposalId } =
      await startWithOpened();
    editor.comesAtOnce = false;
    void panel.review();
    await settle();
    const applying = showReview.mock.lastCall![0].apply("seen");
    await settle();
    editor.bring(vi.mocked(requests.applyProposal).mock.lastCall![1].batchId, 3);
    await applying;
    const { title } = server.find(proposalId);
    expect(editor.steps).toMatchObject([{ undoStep: 3, label: `Apply proposal ${title}` }]);
    const { versionBefore, offerAfterUndo } = editor.steps[0]!.note;
    expect(versionBefore).toBe(`Before applying: ${title}`);

    panel.open(server.send());
    await settle();
    offerAfterUndo.run();
    await settle();
    expect(server.find(proposalId).state).toBe("open");
    expect(tell).toHaveBeenLastCalledWith(`Reopened the proposal ${title}.`);
    await requests.deleteProposal(proposalId);
    offerAfterUndo.run();
    await settle();
    expect(tell).toHaveBeenLastCalledWith(
      "The proposal was not reopened. This proposal does not exist anymore.",
    );
  });
});

describe("Apply without a live connection", () => {
  /** The review of an open proposal, where nothing brings the change. */
  async function startWithoutLive() {
    const started = await startWithOpened();
    started.editor.isConnected = false;
    started.editor.comesAtOnce = false;
    void started.panel.review();
    await settle();
    const { askBeforeApplying, apply } = started.showReview.mock.lastCall![0];
    /** Apply, and the answer to its question. */
    const applyAfter = async (isYes: boolean) => {
      const asking = askBeforeApplying();
      started.panel.applyQuestion?.answer(isYes);
      return (await asking) ? apply("seen") : null;
    };
    return { ...started, askBeforeApplying, applyAfter };
  }

  test("PR-04.8 it asks first, and a no changes nothing", async () => {
    const { panel, editor, requests, askBeforeApplying } = await startWithoutLive();
    editor.isUnsaved = true;
    const asking = askBeforeApplying();
    expect(panel.applyQuestion).toMatchObject({
      title: openedProposal(panel).title,
      hasUnsavedChanges: true,
    });
    panel.applyQuestion?.answer(false);
    expect(await asking).toBe(false);
    expect(panel.applyQuestion).toBeNull();
    expect(editor.calls).toEqual([]);
    expect(requests.applyProposal).not.toHaveBeenCalled();
  });

  test("PR-04.8 it saves, applies and loads the diagram again, in this order", async () => {
    const { panel, editor, requests, tell, applyAfter } = await startWithoutLive();
    editor.isUnsaved = true;
    vi.mocked(requests.applyProposal).mockImplementationOnce(async () => {
      expect(editor.calls).toEqual(["save"]);
      return { revision: 3, versionId: "before" };
    });
    await applyAfter(true);
    expect(requests.applyProposal).toHaveBeenCalledTimes(1);
    expect(editor.calls).toEqual(["save", "loadAgain"]);
    expect(editor.steps).toEqual([]);
    expect(tell).not.toHaveBeenCalled();
    expect(panel.applyQuestion).toBeNull();
  });

  test("PR-04.8 a save that fails applies nothing", async () => {
    const { editor, requests, applyAfter } = await startWithoutLive();
    editor.isUnsaved = true;
    editor.saveProblem = "It was saved somewhere else.";
    await expect(applyAfter(true)).rejects.toThrow(/^It was saved somewhere else\.$/);
    expect(requests.applyProposal).not.toHaveBeenCalled();
    expect(editor.calls).toEqual(["save"]);
  });

  test("PR-04.8 a failure after the save says that the changes were saved", async () => {
    const { server, proposalId, editor, requests, tell, applyAfter } = await startWithoutLive();
    editor.isUnsaved = true;
    vi.mocked(requests.applyProposal).mockRejectedValueOnce(noConnection());
    await expect(applyAfter(true)).rejects.toThrow("Your changes were saved. No connection.");
    expect(server.find(proposalId).state).toBe("open");

    editor.isUnsaved = true;
    const outdated = { code: "review_outdated", message: "Look at it again.", status: 409 };
    vi.mocked(requests.applyProposal).mockRejectedValueOnce(new AuthRequestError(outdated));
    await expect(applyAfter(true)).rejects.toBeInstanceOf(ReviewOutdatedError);
    expect(tell).toHaveBeenLastCalledWith("Your changes were saved.");

    // Nothing was unsaved, so there is nothing to say of it.
    vi.mocked(requests.applyProposal).mockRejectedValueOnce(noConnection());
    await expect(applyAfter(true)).rejects.toThrow(/^No connection\.$/);
    expect(editor.calls).toEqual(["save", "save", "save"]);
  });

  test("PR-04.8 when the diagram cannot be loaded again it says that the proposal was applied", async () => {
    const { server, proposalId, editor, tell, applyAfter } = await startWithoutLive();
    editor.isLoadable = false;
    await applyAfter(true);
    expect(server.find(proposalId).state).toBe("applied");
    expect(tell).toHaveBeenCalledExactlyOnceWith(
      "The proposal was applied. Reload the page to see the diagram with it.",
    );
  });

  test("PR-04.8 a connection that ends just then has nothing saved unasked", async () => {
    const { panel, editor, requests, showReview } = await startWithOpened();
    void panel.review();
    await settle();
    const { askBeforeApplying, apply } = showReview.mock.lastCall![0];
    expect(await askBeforeApplying()).toBe(true);
    editor.isConnected = false;
    editor.isStored = false;
    await expect(apply("seen")).rejects.toThrow("have not reached the server yet");
    expect(editor.calls).toEqual([]);
    expect(requests.applyProposal).not.toHaveBeenCalled();
  });

  test("PR-04.8 a change that no connection brings any more is loaded", async () => {
    const { panel, editor, showReview } = await startWithOpened();
    editor.comesAtOnce = false;
    void panel.review();
    await settle();
    const applying = showReview.mock.lastCall![0].apply("seen");
    await settle();
    editor.isConnected = false;
    await vi.advanceTimersByTimeAsync(longestWaitForChange);
    await applying;
    expect(editor.calls).toEqual(["loadAgain"]);
  });

  test("PR-04.8 a proposal that is deleted meanwhile takes the question with it", async () => {
    const { panel, raihansRequests, proposalId, askBeforeApplying } = await startWithoutLive();
    const asking = askBeforeApplying();
    await raihansRequests.deleteProposal(proposalId);
    await panel.load();
    expect(await asking).toBe(false);
    expect(panel.applyQuestion).toBeNull();
  });

  test("VH-07.3 the version is not said to be deleted before it was asked for", async () => {
    const { panel, requests, raihansRequests, proposalId } = await startWithOpened();
    await raihansRequests.applyProposal(proposalId, { batchId: "", digest: "" });
    const reading = holdBack(requests, "readProposal");
    await panel.decline(null);
    expect(openedProposal(panel)).toMatchObject({ state: "applied", appliedVersionId: undefined });
    reading.letGo();
    await settle();
    expect(openedProposal(panel).appliedVersionId).toBe("before");
    expect(panel.versionAddress("before")).toBe("/versions/before");
  });
});
