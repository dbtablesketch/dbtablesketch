// Looking for news of the discussions without a live connection (RT-03.8): again and again while the
// page is visible, and never while it is hidden.
import { on } from "svelte/events";

/** Less than the 30 seconds after which a message has to show, which leaves time for the requests. */
export const pollingMilliseconds = 25_000;

/**
 * Calls `look` again and again until the returned function is called. A page that becomes visible
 * reads everything by itself, so the time begins anew then.
 */
export function pollWhileVisible(look: () => void, page: Document = document): () => void {
  let timer: ReturnType<typeof setInterval> | undefined;
  const followVisibility = () => {
    clearInterval(timer);
    if (page.visibilityState === "visible") {
      timer = setInterval(look, pollingMilliseconds);
    }
  };
  followVisibility();
  const stopFollowing = on(page, "visibilitychange", followVisibility);
  return () => {
    clearInterval(timer);
    stopFollowing();
  };
}
