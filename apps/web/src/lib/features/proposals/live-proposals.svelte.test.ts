// What the live connection says of proposals only asks to read again, at most once a second (PR-02.2).
import type { LiveJoinedMessage, LiveProposalMessage } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { LiveProposals } from "./live-proposals.svelte.ts";

const joined = { type: "joined" } as LiveJoinedMessage;
const sent: LiveProposalMessage = {
  type: "proposal",
  proposal_id: "proposal-0001",
  change: "sent",
  user_name: "Raihan",
  open_count: 1,
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

function startLive() {
  const reach = { canRead: true };
  const read = vi.fn<() => void>();
  return { reach, read, live: new LiveProposals({ read, canRead: () => reach.canRead }) };
}

test("PR-02.2 joining and each message read again, also after a lost connection", async () => {
  const { live, read } = startLive();
  live.take(joined);
  expect(live.isFollowing).toBe(true);
  expect(read).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1_000);
  live.take(sent);
  expect(read).toHaveBeenCalledTimes(2);
  live.take(null);
  expect(live.isFollowing).toBe(false);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(read).toHaveBeenCalledTimes(2);
  live.take(joined);
  expect(read).toHaveBeenCalledTimes(3);
});

test("PR-02.2 many messages at once are read once a second, the last one too", async () => {
  const { live, read } = startLive();
  for (let count = 0; count < 20; count += 1) {
    live.take(sent);
  }
  expect(read).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(999);
  expect(read).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(read).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(read).toHaveBeenCalledTimes(2);
});

test("PR-02.2 nothing is read out of reach, nor after the diagram was left", async () => {
  const { live, reach, read } = startLive();
  reach.canRead = false;
  live.take(joined);
  expect(read).not.toHaveBeenCalled();
  reach.canRead = true;
  live.take(sent);
  live.take(sent);
  live.stop();
  await vi.advanceTimersByTimeAsync(5_000);
  expect(read).toHaveBeenCalledTimes(1);
});
