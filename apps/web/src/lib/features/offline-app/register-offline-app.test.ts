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
  const getRegistration = vi.fn(async () => undefined as ServiceWorkerRegistration | undefined);
  const browser: OfflineAppBrowser = {
    serviceWorker: { register, getRegistration },
    locks: undefined,
    isSaveDataOn: false,
    isInFrame: false,
    ...changes,
  };
  return { browser, register, getRegistration };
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

test("PG-18.4 somebody who saves data now is still offered a new version by an earlier worker", async () => {
  const { browser, register, getRegistration } = browserWith({ isSaveDataOn: true });
  const registration = {} as ServiceWorkerRegistration;
  getRegistration.mockResolvedValue(registration);
  expect(await registerOfflineApp(browser)).toBe(registration);
  expect(getRegistration).toHaveBeenCalledExactlyOnceWith("/");
  expect(register).not.toHaveBeenCalled();
});

test("PG-18.8 a browser without workers, or one that refuses, is no error", async () => {
  await registerOfflineApp(browserWith({ serviceWorker: undefined }).browser);
  const register = vi.fn(() => Promise.reject(new DOMException("blocked", "SecurityError")));
  const getRegistration = vi.fn(async () => undefined);
  const { browser } = browserWith({ serviceWorker: { register, getRegistration } });
  expect(await registerOfflineApp(browser)).toBeNull();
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
