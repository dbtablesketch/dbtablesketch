// Offers a new version on whatever page is open (PG-18.4): what the browser says of the app's worker,
// the message in the corner for messages, and the reload that somebody asked for.
import { isSaveDataOn } from "#lib/core";

import { showNewVersionMessage, showNotReloaded } from "./new-version-message.ts";
import { NewVersionState } from "./new-version-state.svelte.ts";
import { openPage } from "./open-page.svelte.ts";
import { workerMessages } from "./worker-messages.ts";

function browserMemory(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Runs for as long as the page lives. */
export function followNewVersion(registration: ServiceWorkerRegistration): void {
  const newVersion = new NewVersionState({
    registration,
    isControlled: () => navigator.serviceWorker.controller !== null,
    memory: browserMemory(),
    now: () => Date.now(),
    mayLook: !isSaveDataOn(),
    prepareForReload: async () => (await openPage.prepareForReload?.()) ?? true,
    reloadPage: () => location.reload(),
    tellNotReloaded: showNotReloaded,
  });
  $effect.root(() => {
    $effect(() => {
      if (newVersion.isOffered && !openPage.isMessageHeld) {
        return showNewVersionMessage({
          onReload: () => void newVersion.reload(),
          onClose: () => newVersion.close(),
        });
      }
    });
  });
  newVersion.start();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void newVersion.lookWhenDue();
    }
  });
  navigator.serviceWorker.controller?.postMessage(workerMessages.pageIsIdle);
}
