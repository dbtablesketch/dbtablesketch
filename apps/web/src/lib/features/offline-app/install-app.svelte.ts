// Help > Install app (PG-18.6): the browser says once that the app can be installed, maybe before any
// code of the app runs, so a script in the static build's page keeps its offer (web-app-manifest.ts).
// The app asks nobody by itself: only this entry opens the browser's question.
import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

/** The browser's `beforeinstallprompt` event (Chromium only, so not in TypeScript's DOM types). */
export type InstallOffer = Event & { prompt: () => Promise<unknown> };

/** The parts of the window this needs, so tests can bring their own. */
export type InstallWindow = Pick<
  Window,
  "addEventListener" | "removeEventListener" | "matchMedia"
> & {
  /** Kept by the page's script until the app is installed, and until it is used. */
  keptInstallOffer?: InstallOffer | null;
};

export class InstallApp {
  #offer = $state.raw<InstallOffer | null>(null);
  readonly #window: InstallWindow;

  constructor(installWindow: InstallWindow = window) {
    this.#window = installWindow;
  }

  /** Whether the browser offers to install now, and this is not the installed app's own window. */
  get isOffered(): boolean {
    return this.#offer !== null && !this.#window.matchMedia("(display-mode: standalone)").matches;
  }

  /** Follows what the browser offers, until the returned function is called. */
  follow(): () => void {
    // The page's script listens before this, so it has kept or dropped the offer by then.
    const readKeptOffer = () => (this.#offer = this.#window.keptInstallOffer ?? null);
    readKeptOffer();
    const eventNames = ["beforeinstallprompt", "appinstalled"];
    for (const eventName of eventNames) {
      this.#window.addEventListener(eventName, readKeptOffer);
    }
    return () => {
      for (const eventName of eventNames) {
        this.#window.removeEventListener(eventName, readKeptOffer);
      }
    };
  }

  /** Opens the browser's question. An offer works once; after a refusal the browser may send another. */
  async install(): Promise<void> {
    const offer = this.#offer;
    if (offer === null) {
      return;
    }
    this.#window.keptInstallOffer = null;
    this.#offer = null;
    try {
      await offer.prompt();
    } catch {
      // The browser did not open it, and its own menu still can.
    }
  }
}

/** The entry of the Help menu and the command palette. */
export function installAppCommand(
  installApp: Pick<InstallApp, "isOffered" | "install">,
): EditorCommand {
  return {
    id: "help.installApp",
    label: editorMessages.installApp,
    isOffered: () => installApp.isOffered,
    run: () => void installApp.install(),
  };
}
