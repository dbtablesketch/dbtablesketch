// Looking for news without a live connection (RT-03.8): only while the page is visible.
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { pollingMilliseconds, pollWhileVisible } from "./discussion-polling.ts";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function startPolling(visibility: DocumentVisibilityState = "visible") {
  const page = Object.assign(new EventTarget(), { visibilityState: visibility });
  const look = vi.fn();
  const stop = pollWhileVisible(look, page as unknown as Document);
  const become = (newVisibility: DocumentVisibilityState) => {
    page.visibilityState = newVisibility;
    page.dispatchEvent(new Event("visibilitychange"));
  };
  return { become, look, stop };
}

test("RT-03.8 a visible page looks again and again, more often than every 30 seconds", () => {
  const { look } = startPolling();
  expect(pollingMilliseconds).toBeLessThan(30_000);
  expect(look).not.toHaveBeenCalled();
  vi.advanceTimersByTime(pollingMilliseconds * 3);
  expect(look).toHaveBeenCalledTimes(3);
});

test("RT-03.8 a hidden page never looks, and one that is visible again waits its whole time", () => {
  const { become, look } = startPolling("hidden");
  vi.advanceTimersByTime(pollingMilliseconds * 10);
  become("visible");
  vi.advanceTimersByTime(pollingMilliseconds - 1);
  expect(look).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(look).toHaveBeenCalledTimes(1);
  become("hidden");
  vi.advanceTimersByTime(pollingMilliseconds * 10);
  expect(look).toHaveBeenCalledTimes(1);
  // Told twice that it is visible, it still looks once at a time.
  become("visible");
  become("visible");
  vi.advanceTimersByTime(pollingMilliseconds);
  expect(look).toHaveBeenCalledTimes(2);
});

test("RT-03.8 it ends for good when it is stopped", () => {
  const { become, look, stop } = startPolling();
  stop();
  become("hidden");
  become("visible");
  vi.advanceTimersByTime(pollingMilliseconds * 3);
  expect(look).not.toHaveBeenCalled();
});
