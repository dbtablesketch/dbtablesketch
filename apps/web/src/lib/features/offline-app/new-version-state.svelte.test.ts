import { expect, test, vi } from "vitest";

import {
  lookedForVersionKey,
  NewVersionState,
  type NewVersionBrowser,
} from "./new-version-state.svelte.ts";

const hourMilliseconds = 60 * 60 * 1000;

/** A version's worker, which takes over when it is told to. */
class FakeWorker extends EventTarget {
  state: ServiceWorkerState;
  readonly told: unknown[] = [];
  readonly #takesOver: boolean;

  constructor(state: ServiceWorkerState = "installed", { takesOver = true } = {}) {
    super();
    this.state = state;
    this.#takesOver = takesOver;
  }

  readonly postMessage = (message: unknown) => {
    this.told.push(message);
    if (this.#takesOver) {
      queueMicrotask(() => this.become("activating"));
    }
  };

  become(state: ServiceWorkerState): void {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

class FakeRegistration extends EventTarget {
  waiting: FakeWorker | null = null;
  installing: FakeWorker | null = null;
  readonly update = vi.fn(async () => undefined as unknown as ServiceWorkerRegistration);

  /** The browser found a new version and has loaded it whole. */
  finishInstalling(worker: FakeWorker): void {
    this.installing = worker;
    this.dispatchEvent(new Event("updatefound"));
    this.installing = null;
    this.waiting = worker;
    worker.become("installed");
  }
}

function startedState(
  changes: Partial<NewVersionBrowser> = {},
  registration = new FakeRegistration(),
) {
  const clock = { now: 1_800_000_000_000 };
  const entries = new Map<string, string>();
  const memory = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  };
  const steps: string[] = [];
  const state = new NewVersionState({
    registration: registration as unknown as NewVersionBrowser["registration"],
    isControlled: () => true,
    memory,
    now: () => clock.now,
    mayLook: true,
    prepareForReload: async () => steps.push("kept") > 0,
    reloadPage: () => steps.push("reloaded"),
    tellNotReloaded: () => steps.push("told"),
    ...changes,
  });
  state.start();
  return { state, registration, clock, entries, steps };
}

test("PG-18.4 a version is offered once it is loaded whole, and nothing reloads by itself", () => {
  const { state, registration, steps } = startedState();
  expect(state.isOffered).toBe(false);
  const failedWorker = new FakeWorker("installing");
  registration.installing = failedWorker;
  registration.dispatchEvent(new Event("updatefound"));
  registration.installing = null;
  failedWorker.become("redundant");
  expect(state.isOffered).toBe(false);

  registration.finishInstalling(new FakeWorker("installing"));
  expect(state.isOffered).toBe(true);
  expect(steps).toEqual([]);
});

test("PG-18.4 a version that waited before the page opened is offered", () => {
  const registration = new FakeRegistration();
  registration.waiting = new FakeWorker();
  expect(startedState({}, registration).state.isOffered).toBe(true);
  // A page without a worker may run the new version already.
  expect(startedState({ isControlled: () => false }, registration).state.isOffered).toBe(false);
});

test("PG-18.4 Reload changes the worker, then keeps what is not saved, then loads the page", async () => {
  const { state, registration, steps } = startedState();
  const worker = new FakeWorker();
  registration.finishInstalling(worker);
  worker.addEventListener("statechange", () => steps.push(worker.state));
  await state.reload();
  expect(worker.told).toEqual(["take-over"]);
  expect(steps).toEqual(["activating", "kept", "reloaded"]);
  expect(state.isOffered).toBe(false);
});

test("PG-18.4 a worker that does not take over holds Reload up for a few seconds only", async () => {
  const { state, registration, steps } = startedState({ takeOverMilliseconds: 5 });
  registration.finishInstalling(new FakeWorker("installing", { takesOver: false }));
  await state.reload();
  expect(steps).toEqual(["kept", "reloaded"]);
});

test("PG-18.4 when what is not saved cannot be kept the page stays, and Reload is offered again", async () => {
  const prepareForReload = vi
    .fn<() => Promise<boolean>>()
    .mockRejectedValueOnce(new Error("full"))
    .mockResolvedValueOnce(false)
    .mockResolvedValue(true);
  const { state, registration, steps } = startedState({ prepareForReload });
  registration.finishInstalling(new FakeWorker());
  await state.reload();
  expect(state.isOffered).toBe(true);
  await state.reload();
  expect(steps).toEqual(["told", "told"]);
  await state.reload();
  expect(steps).toEqual(["told", "told", "reloaded"]);
});

test("PG-18.4 the message goes when another tab has changed to the version", () => {
  const { state, registration, steps } = startedState();
  const worker = new FakeWorker();
  registration.finishInstalling(worker);
  worker.become("activating");
  expect(state.isOffered).toBe(false);
  expect(steps).toEqual([]);
});

test("PG-18.4 a version is offered once in a tab, and the next one again", () => {
  const { state, registration } = startedState();
  registration.finishInstalling(new FakeWorker());
  state.close();
  expect(state.isOffered).toBe(false);
  registration.dispatchEvent(new Event("updatefound"));
  expect(state.isOffered).toBe(false);
  registration.finishInstalling(new FakeWorker());
  expect(state.isOffered).toBe(true);
});

test("PG-18.4 a new version is looked for at most once an hour, for all tabs together", async () => {
  const { state, registration, clock, entries } = startedState();
  expect(entries.get(lookedForVersionKey)).toBe(String(clock.now));
  clock.now += hourMilliseconds - 1;
  await state.lookWhenDue();
  expect(registration.update).not.toHaveBeenCalled();
  clock.now += 1;
  await state.lookWhenDue();
  await state.lookWhenDue();
  expect(registration.update).toHaveBeenCalledOnce();

  // Another tab has just looked.
  clock.now += 2 * hourMilliseconds;
  entries.set(lookedForVersionKey, String(clock.now - 1));
  await state.lookWhenDue();
  expect(registration.update).toHaveBeenCalledOnce();

  // The computer's clock was set back.
  entries.set(lookedForVersionKey, String(clock.now + hourMilliseconds));
  await state.lookWhenDue();
  expect(registration.update).toHaveBeenCalledTimes(2);
});

test("PG-18.4 a look without a network does not count, and nobody who saves data looks", async () => {
  const { state, registration, clock } = startedState();
  clock.now += hourMilliseconds;
  registration.update.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await state.lookWhenDue();
  await state.lookWhenDue();
  expect(registration.update).toHaveBeenCalledTimes(2);

  const saving = startedState({ mayLook: false });
  saving.clock.now += hourMilliseconds;
  await saving.state.lookWhenDue();
  expect(saving.registration.update).not.toHaveBeenCalled();
});

test("PG-18.4 a browser whose storage is blocked still offers and looks", async () => {
  const { state, registration } = startedState({ memory: null });
  await state.lookWhenDue();
  expect(registration.update).toHaveBeenCalledOnce();
  registration.finishInstalling(new FakeWorker());
  expect(state.isOffered).toBe(true);
});
