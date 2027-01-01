// The page's side of the installed app (PG-18.8): it registers the service worker, and holds a lock
// that tells the worker which version this page runs. Loaded after the first page (app-prefetch.ts).
import { isSaveDataOn } from "#lib/core";
import { appBasePath } from "#lib/storage/app-base-path.ts";

import { serviceWorkerFile } from "./files-of-build.ts";
import { appFilesCacheName } from "./offline-app-names.ts";

/** The parts of the browser this needs, so tests can bring their own. */
export type OfflineAppBrowser = {
  /** Undefined where the browser has none, as on an address without HTTPS. */
  serviceWorker: Pick<ServiceWorkerContainer, "register" | "getRegistration"> | undefined;
  locks: Pick<LockManager, "request"> | undefined;
  isSaveDataOn: boolean;
  isInFrame: boolean;
};

function thisBrowser(): OfflineAppBrowser {
  return {
    serviceWorker: navigator.serviceWorker,
    locks: navigator.locks,
    isSaveDataOn: isSaveDataOn(),
    isInFrame: window.top !== window,
  };
}

/**
 * Holds the lock of this page's version for as long as the page lives. The browser gives it back by
 * itself when the tab ends, also after a crash, so the worker knows whose files are still in use.
 */
export function holdAppFiles(browser: OfflineAppBrowser = thisBrowser()): void {
  browser.locks
    ?.request(
      appFilesCacheName(appBasePath, __APP_BUILD_NAME__),
      { mode: "shared" },
      () => new Promise<never>(() => {}),
    )
    .catch(() => {
      // A page whose storage is blocked has no locks, and no worker either.
    });
}

/**
 * Registers the worker, which then loads the whole app once more into its own cache: not for
 * somebody who asked to save data, who keeps the worker of an earlier visit, nor for a page inside
 * another site's. Null without a worker: when the browser refuses, the app works as it did, with a
 * network.
 */
export async function registerOfflineApp(
  browser: OfflineAppBrowser = thisBrowser(),
): Promise<ServiceWorkerRegistration | null> {
  const { serviceWorker, isInFrame } = browser;
  if (serviceWorker === undefined || isInFrame) {
    return null;
  }
  const scope = `${appBasePath}/`;
  try {
    if (browser.isSaveDataOn) {
      return (await serviceWorker.getRegistration(scope)) ?? null;
    }
    return await serviceWorker.register(`${appBasePath}/${serviceWorkerFile}`, { scope });
  } catch {
    // Private windows and blocked storage refuse it; nothing of that is for the person to do.
    return null;
  }
}
