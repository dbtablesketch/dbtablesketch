// The service worker of a build with PUBLIC_OFFLINE_APP=false (PG-18.8): it takes the place of the
// real one, deletes the files that every version of this app kept, and removes itself. A browser
// that has the real one asks for the same address again at its next start, so that address always
// has to answer. It shares nothing with the real worker but the names, so what broke there is not
// here too. 08-releases.md says when to use it, and what it costs the tabs that are open.
import { self } from "$app/service-worker";

import { isAppFilesCache } from "#lib/features/offline-app/offline-app-names.ts";

async function removeOfflineApp(): Promise<void> {
  try {
    const cacheNames = await self.caches.keys();
    await Promise.all(
      cacheNames
        .filter((cacheName) => isAppFilesCache(__APP_BASE_PATH__, cacheName))
        .map((cacheName) => self.caches.delete(cacheName)),
    );
  } finally {
    await self.registration.unregister();
  }
}

// At once, without waiting for the tabs that the real worker answers.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(removeOfflineApp());
});
