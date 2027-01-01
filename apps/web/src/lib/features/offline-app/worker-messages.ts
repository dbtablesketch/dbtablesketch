// What a page of the app tells its service worker (PG-18.4, PG-18.5).
export const workerMessages = {
  /** To a worker that waits: somebody clicked Reload, so it takes the place of the old one. */
  takeOver: "take-over",
  /** To the worker that answers: this page has started, so files that nobody runs any more may go. */
  pageIsIdle: "page-is-idle",
} as const;
