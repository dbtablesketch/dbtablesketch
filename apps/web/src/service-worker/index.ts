// The service worker of the static app (PG-18): it keeps the files of its build in the browser, so
// the app starts without a network. It touches no diagram, no setting and no other page's cache. A
// server's build has none (vite.config.ts), and the page registers it (register-offline-app.ts).
//
// It does not claim the pages that were open before it: they run what the network gave them, which
// may be another version.
import { self } from "$app/service-worker";

import { KeptFiles } from "./kept-files.ts";

const keptFiles = new KeptFiles({
  basePath: __APP_BASE_PATH__,
  version: __APP_BUILD_NAME__,
  filePaths: globalThis.filesOfBuild ?? [],
  caches: self.caches,
  fetchFile: (address, options) => fetch(address, options),
});

self.addEventListener("install", (event) => {
  event.waitUntil(keptFiles.keepAll());
});

self.addEventListener("fetch", (event) => {
  const answer = keptFiles.answerTo(event.request, self.location.origin);
  if (answer !== null) {
    // The browser may have thrown a file away: then the network has it, as without a worker.
    event.respondWith(answer.then((keptCopy) => keptCopy ?? fetch(event.request)));
  }
});
