// The proposals of the open diagram before and after their panel is loaded (PR-02.2, PR-02.3, PR-02.5).
import type { LiveJoinedMessage, LiveProposalMessage } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { newObjectId } from "#lib/core";
import type { ChangeReviewState } from "#lib/features/change-review/change-review-state.svelte.ts";
import type { RightPanelTab } from "#lib/state/layout-state.svelte.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { EditorProposals, type EditorProposalsPorts } from "./editor-proposals.svelte.ts";
import type { OpenedProposals } from "./open-proposals.ts";
import { reviewProposal } from "./proposal-review.ts";
import { ProposalsState } from "./proposals-state.svelte.ts";
import {
  holdBack,
  noConnection,
  PretendEditor,
  PretendServer,
  raihan,
  shibbir,
  startTime,
} from "./proposals-under-test.ts";

const joined = { type: "joined" } as LiveJoinedMessage;
const told = { type: "proposal" } as LiveProposalMessage;

beforeEach(() => {
  vi.useFakeTimers({ now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
});

/** What is on its way comes in, and what waits for the next second is read. */
const settle = () => vi.advanceTimersByTimeAsync(1_000);

function startEditor() {
  const server = new PretendServer();
  const requests = server.requestsOf(shibbir);
  vi.spyOn(requests, "listProposals");
  vi.spyOn(requests, "readProposal");
  const access: { level: AccessLevel | null; isEnded: boolean } = { level: "edit", isEnded: false };
  const layout = {
    isRightPanelOpen: false,
    rightPanelTab: "issues" as RightPanelTab,
    setRightPanelOpen: vi.fn((isOpen: boolean) => {
      layout.isRightPanelOpen = isOpen;
    }),
    showRightPanelTab: vi.fn((tab: RightPanelTab) => {
      layout.isRightPanelOpen = true;
      layout.rightPanelTab = tab;
    }),
  };
  /** The editor's review: it stays open until its signal ends. */
  const show = vi.fn<ChangeReviewState["show"]>(
    ({ signal }) =>
      new Promise((resolve) =>
        signal?.addEventListener("abort", () => resolve({ outcome: "closed" })),
      ),
  );
  const open = vi.fn<EditorProposalsPorts["open"]>(
    async ({ changeReview, ...surroundings }) =>
      ({
        proposals: new ProposalsState({
          requests,
          userId: shibbir.id,
          unexpectedAnswer: "Odd answer.",
          ...surroundings,
          showReview: (proposalToReview) => reviewProposal(changeReview(), proposalToReview),
          tell: () => {},
        }),
        userId: shibbir.id,
      }) as OpenedProposals,
  );
  const proposals = new EditorProposals({
    layout,
    level: () => access.level,
    isAccessEnded: () => access.isEnded,
    changeReview: () => ({ show }),
    applyingEditor: new PretendEditor(),
    versionAddress: (versionId) => `/versions/${versionId}`,
    tellApplied: () => {},
    readOpenProposals: () => requests.listProposals("open", null),
    open,
  });
  return { access, layout, open, proposals, requests, server, show };
}

test("PR-02.5 View > Proposals opens and closes the tab, where the diagram has proposals", () => {
  const { access, layout, proposals } = startEditor();
  const [command] = proposals.commands;
  expect(command).toMatchObject({ id: "view.proposals", label: "Proposals" });
  expect(command?.isAvailable?.()).toBe(true);
  void command?.run?.();
  expect(layout).toMatchObject({ isRightPanelOpen: true, rightPanelTab: "proposals" });
  expect(command?.isChecked?.()).toBe(true);
  void command?.run?.();
  expect(layout.isRightPanelOpen).toBe(false);
  access.level = null;
  expect(command?.isAvailable?.()).toBe(false);
});

test("PR-02.5 the panel is loaded when it is first asked for, and once", async () => {
  const { open, proposals } = startEditor();
  proposals.live.take(joined);
  await settle();
  expect(open).not.toHaveBeenCalled();
  await Promise.all([proposals.load(), proposals.load()]);
  await proposals.load();
  expect(open).toHaveBeenCalledTimes(1);
});

test("PR-02.2 the number is there before the panel, and follows the messages with and without it", async () => {
  const { proposals, server } = startEditor();
  server.send();
  expect(proposals.openCount).toBe(0);
  proposals.live.take(joined);
  await settle();
  expect(proposals.openCount).toBe(1);
  server.send();
  proposals.live.take(told);
  await settle();
  expect(proposals.openCount).toBe(2);

  await proposals.load();
  await settle();
  const proposalId = server.send();
  proposals.live.take(told);
  await settle();
  expect(proposals.openCount).toBe(3);
  expect(proposals.opened?.proposals.list).toMatchObject({
    proposals: [{ id: proposalId }, {}, {}],
  });
  await server.requestsOf(raihan).deleteProposal(proposalId);
  proposals.live.take(told);
  await settle();
  expect(proposals.openCount).toBe(2);
});

test("PR-02.2 a message during a slow reading is not lost, and one that fails is made up for", async () => {
  const { proposals, requests, server } = startEditor();
  const listProposals = vi.mocked(requests.listProposals);
  const { letGo } = holdBack(requests, "listProposals");
  proposals.live.take(joined);
  await settle();
  server.send();
  proposals.live.take(told);
  await settle();
  letGo();
  await settle();
  expect(proposals.openCount).toBe(1);

  listProposals.mockRejectedValueOnce(noConnection());
  server.send();
  proposals.live.take(told);
  await settle();
  expect(proposals.openCount).toBe(1);
  proposals.live.take(told);
  await settle();
  expect(proposals.openCount).toBe(2);
});

test("PR-02.3 a link opens its proposal once the panel is loaded, and at once after that", async () => {
  const { layout, proposals, requests, server } = startEditor();
  const [firstId, secondId] = [newObjectId(), newObjectId()];
  server.send({ id: firstId });
  server.send({ id: secondId });
  proposals.showProposal(firstId);
  expect(layout.rightPanelTab).toBe("proposals");
  await settle();
  const panel = proposals.opened?.proposals;
  expect(panel?.opened).toMatchObject({ kind: "ready", id: firstId });
  expect(panel?.isFocusWanted).toBe(true);
  expect(requests.readProposal).toHaveBeenCalledTimes(1);
  proposals.showProposal(secondId);
  await settle();
  expect(panel?.opened).toMatchObject({ kind: "ready", id: secondId });
});

test("PR-02.3 what is no id is gone, and goes into no request", async () => {
  const { proposals, requests } = startEditor();
  proposals.showProposal("../../auth/session");
  await settle();
  proposals.live.take(told);
  await settle();
  expect(proposals.opened?.proposals.opened).toMatchObject({ kind: "gone" });
  expect(requests.readProposal).not.toHaveBeenCalled();
});

test("PR-02.3 after a failed load trying again still opens what the link asked for", async () => {
  const { open, proposals, server } = startEditor();
  const proposalId = newObjectId();
  server.send({ id: proposalId });
  open.mockRejectedValueOnce(noConnection());
  proposals.showProposal(proposalId);
  await settle();
  expect(proposals.hasFailed).toBe(true);
  await proposals.load();
  await settle();
  expect(proposals.hasFailed).toBe(false);
  expect(proposals.opened?.proposals.opened).toMatchObject({ kind: "ready", id: proposalId });
});

test("PR-02.2 whoever has lost the diagram is not told the number, and asks for nothing", async () => {
  const { access, proposals, requests, server } = startEditor();
  server.send();
  proposals.live.take(joined);
  await settle();
  expect(proposals.openCount).toBe(1);
  access.isEnded = true;
  expect(proposals.openCount).toBe(0);
  expect(proposals.end).toBe("access_ended");
  expect(proposals.level).toBe("view");
  vi.mocked(requests.listProposals).mockClear();
  proposals.live.take(told);
  await settle();
  expect(requests.listProposals).not.toHaveBeenCalled();
});

test("PR-02.2 another account sees no number, and gets a panel of its own", async () => {
  const { open, proposals, server } = startEditor();
  server.send();
  await proposals.load();
  await settle();
  expect(proposals.openCount).toBe(1);
  proposals.followAccount(true);
  expect(proposals.openCount).toBe(0);
  expect(proposals.end).toBe("other_account");
  proposals.followAccount(false);
  expect(proposals.opened).toBeNull();
  expect(proposals.end).toBeNull();
  await proposals.load();
  await settle();
  expect(open).toHaveBeenCalledTimes(2);
  expect(proposals.openCount).toBe(1);
});

test("PR-02.3 PR-07.3 a link shows the review of its proposal and applies nothing, also when it is read again meanwhile", async () => {
  const { proposals, requests, server, show } = startEditor();
  const proposalId = newObjectId();
  server.send({ id: proposalId, title: "Add wishlists" });
  const { letGo } = holdBack(requests, "readProposal");
  proposals.showProposal(proposalId);
  await settle();
  expect(proposals.isReviewing).toBe(false);
  // The answer to the link's own reading does not count any more, only what it says of the changes.
  proposals.live.take(told);
  letGo();
  await settle();
  expect(show).toHaveBeenCalledOnce();
  expect(show.mock.lastCall?.[0]).toMatchObject({ title: "Add wishlists", hasOwnIds: true });
  expect(proposals.isReviewing).toBe(true);
  expect(server.find(proposalId).state).toBe("open");
});

test("PR-07.4 Apply is offered by the level of this moment, and never on an ended diagram", async () => {
  const { access, proposals, server, show } = startEditor();
  const proposalId = newObjectId();
  server.send({ id: proposalId });
  proposals.showProposal(proposalId);
  await settle();
  const isApplyOffered = () => show.mock.lastCall?.[0].isApplyOffered?.();
  for (const [level, isOffered] of [
    ["edit", true],
    ["comment", false],
    ["admin", true],
    ["view", false],
  ] as const) {
    access.level = level;
    expect(isApplyOffered(), level).toBe(isOffered);
  }
  access.level = "admin";
  access.isEnded = true;
  expect(isApplyOffered()).toBe(false);
});

test("PR-02.2 another account that signs in closes the review", async () => {
  const { proposals, server, show } = startEditor();
  const proposalId = newObjectId();
  server.send({ id: proposalId });
  proposals.showProposal(proposalId);
  await settle();
  proposals.followAccount(true);
  await settle();
  expect(show.mock.lastCall?.[0].signal?.aborted).toBe(true);
  expect(proposals.isReviewing).toBe(false);
});
