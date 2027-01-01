// The service worker of the static app (PG-18): it keeps the files of its build in the browser, so
// the app starts without a network. It touches no diagram, no setting and no other page's cache. A
// server's build has none (vite.config.ts), and the page registers it (register-offline-app.ts).
//
// It does not claim the pages that were open before it: they run what the network gave them, which
// may be another version. A new one waits until no page of the app is open, or until somebody clicks
// Reload in the message about it (PG-18.4); then it answers every tab, those with old code too.
import { self } from "$app/service-worker";

import { appFilesCacheName } from "#lib/features/offline-app/offline-app-names.ts";
import { workerMessages } from "#lib/features/offline-app/worker-messages.ts";

import { KeptFiles } from "./kept-files.ts";
import { deleteOldVersions } from "./old-versions.ts";

const keptFiles = new KeptFiles({
  basePath: __APP_BASE_PATH__,
  version: __APP_BUILD_NAME__,
  filePaths: globalThis.filesOfBuild ?? [],
  caches: self.caches,
  fetchFile: (address, options) => fetch(address, options),
});

/** Keeps every file, and holds the version's lock meanwhile, so that nobody takes it for an old one. */
async function keepFilesOfThisVersion(): Promise<void> {
  const lockName = appFilesCacheName(__APP_BASE_PATH__, __APP_BUILD_NAME__);
  await self.navigator.locks.request(lockName, { mode: "shared" }, () => keptFiles.keepAll());
}

function isNewestVersion(): boolean {
  const { installing, waiting } = self.registration;
  const isAnswering = ["activating", "activated"].includes(self.serviceWorker.state);
  return isAnswering && installing === null && waiting === null;
}

async function deleteUnusedVersions(): Promise<void> {
  try {
    await deleteOldVersions({
      basePath: __APP_BASE_PATH__,
      version: __APP_BUILD_NAME__,
      caches: self.caches,
      locks: self.navigator.locks,
      readOpenPages: () => self.clients.matchAll({ type: "window", includeUncontrolled: true }),
      isNewestVersion,
    });
  } catch {
    // They only take room: the next page that starts tries again.
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(keepFilesOfThisVersion());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(deleteUnusedVersions());
});

self.addEventListener("message", (event) => {
  if (event.data === workerMessages.takeOver) {
    event.waitUntil(self.skipWaiting());
  } else if (event.data === workerMessages.pageIsIdle) {
    event.waitUntil(deleteUnusedVersions());
  }
});

self.addEventListener("fetch", (event) => {
  const answer = keptFiles.answerTo(event.request, self.location.origin);
  if (answer !== null) {
    // The browser may have thrown a file away: then the network has it, as without a worker.
    event.respondWith(answer.then((keptCopy) => keptCopy ?? fetch(event.request)));
  }
});
