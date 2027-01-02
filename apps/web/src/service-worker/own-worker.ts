// Which worker this is. A page's worker reads `self.serviceWorker`, but Firefox has no such property
// (MDN, ServiceWorkerGlobalScope.serviceWorker), so there it is the registration's active one.

/** The parts of the worker's global scope this needs, so tests can bring their own. */
export type WorkerScope = {
  serviceWorker?: Pick<ServiceWorker, "state">;
  registration: {
    readonly installing: unknown;
    readonly waiting: unknown;
    readonly active: Pick<ServiceWorker, "state"> | null;
  };
};

export class OwnWorker {
  readonly #scope: WorkerScope;
  #activeWorker: Pick<ServiceWorker, "state"> | null = null;

  constructor(scope: WorkerScope) {
    this.#scope = scope;
  }

  /**
   * To be called first in the `activate` event and in a message of a page that this worker answers:
   * both reach the active worker alone. The object is kept, since its state still says when another
   * worker has taken this one's place.
   */
  rememberAsActive(): void {
    this.#activeWorker ??= this.#scope.registration.active;
  }

  /** False while a newer version is loaded or waits, and once another worker has taken its place. */
  isNewestVersion(): boolean {
    const { installing, waiting } = this.#scope.registration;
    const state = (this.#scope.serviceWorker ?? this.#activeWorker)?.state;
    const isAnswering = state === "activating" || state === "activated";
    return isAnswering && installing === null && waiting === null;
  }
}
