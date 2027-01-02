// Which worker this is (src/service-worker/own-worker.ts). The test is here because the worker's folder
// has the types of a worker, not those of Vitest.
import { expect, test } from "vitest";

import { OwnWorker, type WorkerScope } from "../../../service-worker/own-worker.ts";

type WorkerLike = { state: ServiceWorkerState };
type Registration = {
  installing: WorkerLike | null;
  waiting: WorkerLike | null;
  active: WorkerLike | null;
};

const registrationOf = (active: WorkerLike | null): Registration => ({
  installing: null,
  waiting: null,
  active,
});

test("PG-18.3 a worker that the browser names is the newest while it answers and none waits", () => {
  const serviceWorker: WorkerLike = { state: "installing" };
  const registration = registrationOf(null);
  const ownWorker = new OwnWorker({ serviceWorker, registration } satisfies WorkerScope);
  expect(ownWorker.isNewestVersion()).toBe(false);

  serviceWorker.state = "activating";
  expect(ownWorker.isNewestVersion()).toBe(true);
  serviceWorker.state = "activated";
  expect(ownWorker.isNewestVersion()).toBe(true);

  registration.waiting = { state: "installed" };
  expect(ownWorker.isNewestVersion()).toBe(false);
});

test("PG-18.3 in Firefox, which does not name it, the active worker is the newest too", () => {
  const active: WorkerLike = { state: "activating" };
  const registration = registrationOf(active);
  const ownWorker = new OwnWorker({ registration });
  expect(ownWorker.isNewestVersion()).toBe(false);

  ownWorker.rememberAsActive();
  expect(ownWorker.isNewestVersion()).toBe(true);
  registration.installing = { state: "installing" };
  expect(ownWorker.isNewestVersion()).toBe(false);
});

test("PG-18.5 in Firefox a worker that another one replaced is not the newest any more", () => {
  const replaced: WorkerLike = { state: "activated" };
  const registration = registrationOf(replaced);
  const ownWorker = new OwnWorker({ registration });
  ownWorker.rememberAsActive();

  replaced.state = "redundant";
  registration.active = { state: "activated" };
  ownWorker.rememberAsActive();
  expect(ownWorker.isNewestVersion()).toBe(false);
});
