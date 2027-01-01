// What the tests of the panel's state share: two people on one pretend server, a clock that is set
// forward by hand and requests that wait or fail when a test wants it.
import { vi } from "vitest";

import { newObjectId } from "#lib/core";
import type {
  DiscussionAnchor,
  DiscussionRequests,
  ThreadListPage,
} from "#lib/server-api/discussions-client.ts";
import { AuthRequestError, unreachableCode } from "#lib/server-api/server-api-request.ts";
import type { AccessLevel } from "#lib/storage/server-storage.ts";

import { DiscussionsState, type DiscussionsPorts } from "./discussions-state.svelte.ts";
import { FakeDiscussions } from "./fake-discussions.ts";
import type { ThreadState } from "./thread-state.svelte.ts";
import type { RunLater } from "./undo-offer.svelte.ts";

export const ada = { id: "ada", name: "Ada" };
export const omar = { id: "omar", name: "Omar" };

export const usersTable: DiscussionAnchor = { kind: "table", id: "users" };
export const wholeDiagram: DiscussionAnchor = { kind: "diagram" };

export const noConnection = () =>
  new AuthRequestError({ code: unreachableCode, message: "No connection.", status: 0 });

/**
 * Ada's panel and Omar's requests. Every request of Ada's is a spy that goes on to the server;
 * `serverRequests` are the same ones without it, for an answer that comes late or gets lost.
 */
export function startPanel(
  level: AccessLevel = "comment",
  ports: Pick<DiscussionsPorts, "kind" | "whenDiagramStored" | "tellOfAttaching" | "words"> = {},
) {
  const server = new FakeDiscussions({ people: [ada, omar] });
  const requests = server.requestsOf(ada, level);
  for (const name of Object.keys(requests) as (keyof DiscussionRequests)[]) {
    vi.spyOn(requests, name);
  }
  const clock = new HandClock();
  const panel = new DiscussionsState({
    requests,
    makeId: newObjectId,
    unexpectedAnswer: "Odd answer.",
    runLater: clock.runLater,
    ...ports,
  });
  return {
    server,
    requests,
    serverRequests: server.requestsOf(ada, level),
    omarsRequests: server.requestsOf(omar),
    clock,
    panel,
  };
}

/** Starts a thread and answers its id. */
export async function startThread(
  requests: DiscussionRequests,
  text: string,
  anchor: DiscussionAnchor = wholeDiagram,
): Promise<string> {
  const threadId = newObjectId();
  await requests.startThread({ threadId, messageId: newObjectId(), anchor, text });
  return threadId;
}

export async function answer(
  requests: DiscussionRequests,
  threadId: string,
  text: string,
): Promise<void> {
  await requests.addMessage(threadId, { messageId: newObjectId(), text });
}

/** Opens a thread in the panel and answers it once it is there. */
export async function openThread(panel: DiscussionsState, threadId: string): Promise<ThreadState> {
  await panel.showThread(threadId);
  if (panel.openThread?.view.kind !== "ready") {
    throw new Error("the thread is not open");
  }
  return panel.openThread;
}

export const textsOf = (thread: ThreadState): (string | null)[] =>
  thread.messages.map((message) => message.text);

export const emptyListPage: ThreadListPage = { threads: [], nextCursor: null, discussionCount: 0 };

/** Lets every answer that is ready arrive. */
export async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
}

/** A promise that a test keeps back until it wants the answer. */
export function heldBack(): { released: Promise<void>; release: () => void } {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { released, release };
}

/** Time that passes only when a test says so. */
export class HandClock {
  #milliseconds = 0;
  #waiting: { at: number; run: () => void }[] = [];

  readonly runLater: RunLater = (run, milliseconds) => {
    const entry = { at: this.#milliseconds + milliseconds, run };
    this.#waiting.push(entry);
    return () => {
      this.#waiting = this.#waiting.filter((other) => other !== entry);
    };
  };

  get waitingCount(): number {
    return this.#waiting.length;
  }

  setForward(milliseconds: number): void {
    this.#milliseconds += milliseconds;
    const due = this.#waiting.filter((entry) => entry.at <= this.#milliseconds);
    this.#waiting = this.#waiting.filter((entry) => !due.includes(entry));
    for (const entry of due) {
      entry.run();
    }
  }
}
