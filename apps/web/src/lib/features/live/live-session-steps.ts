// Steps for the tests of the live session: a core that keeps what waits as the real one does, a
// clock that moves only when the test moves it, and the server's messages.
import type {
  EventPayload,
  EventType,
  LiveAccess,
  LiveBatchMessage,
  LiveReplacedChange,
  LiveSentBatch,
  LiveServerMessage,
  LiveUnsentCode,
  RequestPayload,
  RequestType,
} from "@dbtablesketch/core-protocol";

import type { CoreClient } from "#lib/core";
import type { KeptChanges } from "#lib/storage/recovery-drafts.ts";

import { FakeLiveConnection } from "./fake-live-connection.ts";
import {
  LiveSession,
  type LiveReceived,
  type LiveSessionOptions,
  type LoadedDiagram,
} from "./live-session.svelte.ts";

/** A column that somebody has not finished typing. */
export const unfinishedCode: LiveUnsentCode = {
  text: "Table users {\n  id int\n}\n",
  changes: [{ from: 23, to: 23, insert: "  email varchar(\n" }],
};

type FakeTimer = { runAt: number; run: () => void };

export const appVersion = "0.3.0";
export const changeTooLargeText = "The change is too large";

export function fakeTimer() {
  let currentTime = 0;
  const timers = new Set<FakeTimer>();
  return {
    onlineEvents: new EventTarget(),
    now: () => currentTime,
    setTimer: (run: () => void, delayMilliseconds: number) => {
      const timer = { runAt: currentTime + delayMilliseconds, run };
      timers.add(timer);
      return timer as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (timer: ReturnType<typeof setTimeout>) => {
      timers.delete(timer as unknown as FakeTimer);
    },
    /** How long until the next timer runs; null without one. */
    get nextDelay(): number | null {
      const times = [...timers].map((timer) => timer.runAt - currentTime);
      return times.length === 0 ? null : Math.min(...times);
    },
    advance: (milliseconds: number) => {
      currentTime += milliseconds;
      for (const timer of [...timers]) {
        if (timer.runAt <= currentTime) {
          timers.delete(timer);
          timer.run();
        }
      }
    },
  };
}

/** Lets every promise that needs no timer and no worker finish. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 100; turn += 1) {
    await Promise.resolve();
  }
}

/** The core's half of live editing, without a document. */
export class FakeCore {
  readonly requests: { type: RequestType; payload: unknown }[] = [];
  waiting: LiveSentBatch[] = [];
  /** The typed code that is in no batch. */
  unsentCode: LiveUnsentCode | null = null;
  /** Makes the next request of this type fail. */
  failingRequest: RequestType | null = null;
  /** A change that is on its way to the core, which has it before the next `live.stop`. */
  changeOnItsWay: string | null = null;
  /** What the next batch takes the place of. */
  nextReplaced: LiveReplacedChange[] = [];
  /** The labels of the batches that the server makes for this tab, by their ids. */
  readonly expected = new Map<string, string>();
  #isConnected = false;
  readonly #listeners = new Map<EventType, (payload: unknown) => void>();

  readonly client = {
    on: (event: EventType, listener: (payload: unknown) => void) => {
      this.#listeners.set(event, listener);
      return () => this.#listeners.delete(event);
    },
    request: async (type: RequestType, payload: unknown) => this.#answer(type, payload),
  } as unknown as Pick<CoreClient, "request" | "on">;

  get requestTypes(): RequestType[] {
    return this.requests.map((request) => request.type);
  }

  /** The person changes something. */
  change(batchId: string, name = "Book shop"): void {
    const batch: LiveSentBatch = {
      type: "batch",
      batch_id: batchId,
      base_revision: 4,
      created_ids: [],
      operations: [{ op: "diagram.update", set: { name } }],
    };
    this.waiting.push(batch);
    if (this.#isConnected) {
      this.#tell("live.send", { message: batch });
    }
    this.#tellWaiting();
  }

  /** The person types code that has errors. */
  typeUnfinishedCode(): void {
    this.unsentCode = unfinishedCode;
    this.#tell("live.waiting", { count: this.waiting.length, has_unsent_code: true });
  }

  /** Another document is opened. */
  replaceDocument(): void {
    this.waiting = [];
    this.unsentCode = null;
    this.#isConnected = false;
  }

  #answer(type: RequestType, payload: unknown): unknown {
    this.requests.push({ type, payload });
    if (this.failingRequest === type) {
      this.failingRequest = null;
      throw new Error("The core cannot do this");
    }
    if (type === "live.start") {
      if (!this.#isConnected) {
        this.#isConnected = true;
        for (const message of this.waiting) {
          this.#tell("live.send", { message });
        }
      }
      return {};
    }
    if (type === "live.stop") {
      if (this.changeOnItsWay !== null) {
        this.change(this.changeOnItsWay);
        this.changeOnItsWay = null;
      }
      this.#isConnected = false;
      return {};
    }
    if (type === "live.read_waiting") {
      return {
        changes: this.waiting.map((message) => ({ message, label: "Rename diagram" })),
        ...(this.unsentCode === null ? {} : { unsent_code: this.unsentCode }),
      };
    }
    if (type === "live.expect_own") {
      const { batch_id: batchId, label } = payload as RequestPayload<"live.expect_own">;
      if (label === null) {
        this.expected.delete(batchId);
      } else {
        this.expected.set(batchId, label);
      }
      return {};
    }
    const { message } = payload as RequestPayload<"live.receive">;
    const own = this.waiting.find((batch) => batch.batch_id === message.batch_id);
    if (own !== undefined) {
      this.waiting = this.waiting.filter((batch) => batch !== own);
      this.#tellWaiting();
    }
    if (message.type === "batch") {
      const replaced = this.nextReplaced;
      this.nextReplaced = [];
      const isLocking = message.operations?.some(
        (operation) => operation.op === "diagram.lock" && operation.locked,
      );
      if (isLocking && own === undefined) {
        // Nothing that waits can be in a locked diagram.
        const lockedOut = this.waiting;
        this.waiting = [];
        this.#tellWaiting();
        return {
          revision: message.revision,
          not_applied: lockedOut.map(({ batch_id }) => ({
            batch_id,
            label: "Rename diagram",
            code: "locked",
            message: "This diagram is locked.",
            details: { user_id: message.user_id },
            written_text: batch_id,
          })),
        };
      }
      return {
        revision: message.revision,
        not_applied: [],
        ...(own === undefined ? {} : { is_own: true }),
        ...(this.expected.delete(message.batch_id) ? { is_own: true, own_step: 9 } : {}),
        ...(replaced.length === 0 ? {} : { replaced }),
      };
    }
    const { batch_id, code, message: reason } = message;
    const notApplied = { batch_id, label: "Rename diagram", code, message: reason };
    return { revision: 4, not_applied: own === undefined ? [] : [notApplied] };
  }

  #tellWaiting(): void {
    const hasUnsentCode = this.unsentCode !== null;
    this.#tell("live.waiting", { count: this.waiting.length, has_unsent_code: hasUnsentCode });
  }

  #tell<Type extends EventType>(event: Type, payload: EventPayload<Type>): void {
    this.#listeners.get(event)?.(payload);
  }
}

export function joinedAt(revision: number, access: LiveAccess = "edit"): LiveServerMessage {
  return {
    type: "joined",
    revision,
    access,
    connection_id: "0193b8a0-0000-7000-8000-0000000000c1",
    user_id: "sara",
    people: [],
    discussion_count: 0,
  };
}

export function batchAt(
  revision: number,
  batchId: string,
  changes: Partial<Pick<LiveBatchMessage, "user_id" | "user_name">> = {},
): LiveBatchMessage {
  return {
    type: "batch",
    revision,
    batch_id: batchId,
    connection_id: null,
    user_id: null,
    user_name: null,
    operations: [{ op: "diagram.update", set: { name: "Book shop" } }],
    code_changes: null,
    is_code_written_again: false,
    created_ids: [],
    updated_at: "2026-12-28T09:30:00.000Z",
    replaced: [],
    ...changes,
  };
}

/** Omar locks the diagram, or unlocks it. */
export function lockAt(revision: number, isLocked: boolean): LiveBatchMessage {
  return {
    ...batchAt(revision, `lock ${revision}`, { user_id: "omar", user_name: "Omar" }),
    operations: [{ op: "diagram.lock", locked: isLocked }],
    schema_change: undefined,
  };
}

/** What an earlier page of Sara's could not bring to the server, made at these revisions. */
export function keptFrom(
  revisions: Record<string, number>,
  changes: Partial<KeptChanges> = {},
): KeptChanges {
  return {
    userId: "sara",
    revision: Math.max(...Object.values(revisions)),
    changes: Object.entries(revisions).map(([batchId, revision]) => ({
      message: {
        type: "batch",
        batch_id: batchId,
        base_revision: revision,
        created_ids: [],
        operations: [{ op: "diagram.update", set: { name: batchId } }],
      },
      label: `Rename to ${batchId}`,
    })),
    unsentCode: null,
    isSentByItself: false,
    ...changes,
  };
}

/** A session that has not started, with everything around it played by the test. */
export function liveSessionWith(changes: Partial<LiveSessionOptions> = {}) {
  const core = new FakeCore();
  const connection = new FakeLiveConnection();
  const timer = fakeTimer();
  const received: LiveReceived[] = [];
  const toldLevels: LiveAccess[] = [];
  const server = { revision: 4, loadCount: 0 };
  const loadDiagram = async (): Promise<LoadedDiagram> => {
    server.loadCount += 1;
    return {
      revision: server.revision,
      access: "edit",
      open: async () => core.replaceDocument(),
    };
  };
  const session = new LiveSession({
    diagramId: "shop",
    core: core.client,
    connection,
    loadDiagram,
    readLevel: async () => "edit",
    appVersion,
    changeTooLargeText,
    onReceived: (change) => received.push(change),
    onAccess: (access) => toldLevels.push(access),
    timer,
    ...changes,
  });
  return { session, core, connection, timer, received, toldLevels, server };
}

/** A session that is live at revision 4. */
export async function startLiveSession(changes: Partial<LiveSessionOptions> = {}) {
  const live = liveSessionWith(changes);
  await live.session.start();
  await settle();
  live.connection.accept();
  live.connection.tell(joinedAt(4));
  await settle();
  return live;
}

export type StartedLiveSession = Awaited<ReturnType<typeof startLiveSession>>;

/** The next try is due, and the server takes the connection and lets it join. */
export async function comeBack(
  live: StartedLiveSession,
  revision = 4,
  access: LiveAccess = "edit",
): Promise<void> {
  live.timer.advance(live.timer.nextDelay ?? 0);
  await settle();
  live.connection.accept();
  live.connection.tell(joinedAt(revision, access));
  await settle();
}
