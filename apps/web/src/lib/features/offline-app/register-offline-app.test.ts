import { afterEach, expect, test, vi } from "vitest";

import {
  holdAppFiles,
  registerOfflineApp,
  type OfflineAppBrowser,
} from "./register-offline-app.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

function browserWith(changes: Partial<OfflineAppBrowser> = {}) {
  const register = vi.fn(async () => ({}) as ServiceWorkerRegistration);
  const browser: OfflineAppBrowser = {
    serviceWorker: { register },
    locks: undefined,
    isSaveDataOn: false,
    isInFrame: false,
    ...changes,
  };
  return { browser, register };
}

test("PG-18.8 the worker is registered for the app's own path", async () => {
  const { browser, register } = browserWith();
  await registerOfflineApp(browser);
  expect(register).toHaveBeenCalledExactlyOnceWith("/service-worker.js", { scope: "/" });
});

test("PG-18.8 nobody who saves data gets a worker, nor a page inside another site's", async () => {
  for (const changes of [{ isSaveDataOn: true }, { isInFrame: true }]) {
    const { browser, register } = browserWith(changes);
    await registerOfflineApp(browser);
    expect(register).not.toHaveBeenCalled();
  }
});

test("PG-18.8 a browser without workers, or one that refuses, is no error", async () => {
  await registerOfflineApp(browserWith({ serviceWorker: undefined }).browser);
  const register = vi.fn(() => Promise.reject(new DOMException("blocked", "SecurityError")));
  await registerOfflineApp(browserWith({ serviceWorker: { register } }).browser);
  expect(register).toHaveBeenCalledOnce();
});

test("PG-18.5 a page holds the shared lock of its version and never gives it back", async () => {
  vi.stubGlobal("__APP_BUILD_NAME__", "v1.0.0-abc");
  const isGivenBack = vi.fn();
  const request = vi.fn((_name: string, _options: LockOptions, hold: () => Promise<never>) =>
    hold().finally(isGivenBack),
  );
  const { browser } = browserWith({
    locks: { request } as unknown as NonNullable<OfflineAppBrowser["locks"]>,
  });
  holdAppFiles(browser);
  expect(request).toHaveBeenCalledOnce();
  const [lockName, options] = request.mock.calls[0]!;
  expect(lockName).toBe("dbtablesketch-app-files / v1.0.0-abc");
  expect(options).toEqual({ mode: "shared" });
  await new Promise((resolve) => setTimeout(resolve));
  expect(isGivenBack).not.toHaveBeenCalled();
});

test("PG-18.5 a browser without locks is no error", () => {
  expect(() => holdAppFiles(browserWith().browser)).not.toThrow();
});
