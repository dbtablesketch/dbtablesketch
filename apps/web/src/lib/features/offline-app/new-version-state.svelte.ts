// Whether a new version of the app waits, looking for one, and changing to it (PG-18.4). The browser
// loads a new version's worker by itself when a page opens; the worker then waits, and nothing
// changes before somebody clicks Reload or has closed every tab.
import { storageName } from "#lib/storage/storage-names.ts";

import { workerMessages } from "./worker-messages.ts";

/** When a new version was looked for last, in milliseconds since 1970, by any tab. */
export const lookedForVersionKey = storageName("dbtablesketch.looked-for-new-version");
const hourMilliseconds = 60 * 60 * 1000;
/** A worker that does not take over in this time leaves the page to the old one. */
const takeOverMilliseconds = 5000;

type WaitingWorker = Pick<
  ServiceWorker,
  "state" | "postMessage" | "addEventListener" | "removeEventListener"
>;

/** The parts of the browser this needs, so tests can bring their own. */
export type NewVersionBrowser = {
  registration: Pick<ServiceWorkerRegistration, "update" | "addEventListener"> & {
    readonly waiting: WaitingWorker | null;
    readonly installing: WaitingWorker | null;
  };
  /**
   * Whether a worker answers this page. Without one it runs what the network gave it, which may be
   * the new version already.
   */
  isControlled: () => boolean;
  /** Null when the browser's storage is blocked. */
  memory: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  now: () => number;
  /** False for somebody who asked to save data: then only the browser looks. */
  mayLook: boolean;
  /** Keeps what is not saved; false when the browser did not store it. */
  prepareForReload: () => Promise<boolean>;
  reloadPage: () => void;
  tellNotReloaded: () => void;
  takeOverMilliseconds?: number;
};

export class NewVersionState {
  /** The worker of the version that waits; null without one. */
  #waitingWorker = $state.raw<WaitingWorker | null>(null);
  /** The one whose message was closed: in this tab it is not offered again. */
  #closedWorker = $state.raw<WaitingWorker | null>(null);
  #isReloading = $state(false);
  readonly #browser: NewVersionBrowser;

  constructor(browser: NewVersionBrowser) {
    this.#browser = browser;
  }

  get isOffered(): boolean {
    return (
      this.#waitingWorker !== null &&
      this.#waitingWorker !== this.#closedWorker &&
      !this.#isReloading
    );
  }

  /** Follows the workers of this page's app, also one that was waiting before the page opened. */
  start(): void {
    const { registration } = this.#browser;
    // The browser has just looked by itself, as it does for every page that opens.
    this.#rememberLook();
    registration.addEventListener("updatefound", () => this.#followInstalling());
    this.#followInstalling();
    this.#takeWaiting();
  }

  /** When the window is shown again: at most once an hour for all tabs together. */
  async lookWhenDue(): Promise<void> {
    const { registration, now, mayLook } = this.#browser;
    const lookedAt = this.#readLook();
    // A time to come was written before the computer's clock was set back.
    const isRecent = lookedAt !== null && lookedAt <= now() && now() - lookedAt < hourMilliseconds;
    if (!mayLook || isRecent) {
      return;
    }
    this.#rememberLook();
    try {
      await registration.update();
    } catch {
      // Without a network nothing was looked at, so the next time it is tried again.
      this.#forgetLook();
    }
  }

  /** Closed without an answer: the same version is not offered again in this tab. */
  close(): void {
    this.#closedWorker = this.#waitingWorker;
  }

  /**
   * Only from a click on Reload. The new worker takes over for every tab first; what is not saved is
   * kept last, so nothing that is typed meanwhile is left out.
   */
  async reload(): Promise<void> {
    const worker = this.#waitingWorker;
    if (worker === null || this.#isReloading) {
      return;
    }
    this.#isReloading = true;
    const { prepareForReload, reloadPage, tellNotReloaded } = this.#browser;
    await this.#letTakeOver(worker);
    if (await prepareForReload().catch(() => false)) {
      reloadPage();
      return;
    }
    // The page goes on with its old code, as every other tab does. Its message comes back.
    this.#waitingWorker = worker;
    this.#isReloading = false;
    tellNotReloaded();
  }

  /** Resolves once the new worker answers the next page, or after a few seconds. */
  async #letTakeOver(worker: WaitingWorker): Promise<void> {
    if (worker.state !== "installed") {
      return;
    }
    await new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        worker.removeEventListener("statechange", finish);
        resolve();
      };
      const timer = setTimeout(finish, this.#browser.takeOverMilliseconds ?? takeOverMilliseconds);
      worker.addEventListener("statechange", finish);
      worker.postMessage(workerMessages.takeOver);
    });
  }

  #followInstalling(): void {
    const { installing } = this.#browser.registration;
    installing?.addEventListener("statechange", () => {
      if (installing.state === "installed") {
        this.#takeWaiting();
      }
    });
  }

  #takeWaiting(): void {
    const { registration, isControlled } = this.#browser;
    const { waiting } = registration;
    if (waiting === null || waiting === this.#waitingWorker || !isControlled()) {
      return;
    }
    this.#waitingWorker = waiting;
    waiting.addEventListener("statechange", () => {
      // Another tab changed to it, or a newer one came in its place.
      if (this.#waitingWorker === waiting && !this.#isReloading) {
        this.#waitingWorker = null;
      }
    });
  }

  #readLook(): number | null {
    try {
      const lookedAt = Number(this.#browser.memory?.getItem(lookedForVersionKey) ?? Number.NaN);
      return Number.isFinite(lookedAt) ? lookedAt : null;
    } catch {
      return null;
    }
  }

  #rememberLook(): void {
    try {
      this.#browser.memory?.setItem(lookedForVersionKey, String(this.#browser.now()));
    } catch {
      // A full storage: then it is looked for more often.
    }
  }

  #forgetLook(): void {
    try {
      this.#browser.memory?.removeItem(lookedForVersionKey);
    } catch {
      // Blocked meanwhile.
    }
  }
}
