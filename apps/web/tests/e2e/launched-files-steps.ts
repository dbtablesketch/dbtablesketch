// A made-up `launchQueue` (PG-18.7): no test can install an app, so the page finds the files that
// `launchWithFiles` named, as real handles of the browser's own file system (device-files.ts).
import type { Page } from "@playwright/test";

import { needsLaunchQueue } from "./browser-abilities";

const launchedFilesKey = "e2e.launchedFiles";

/** Gives every page of this tab the queue. Like the browser, it hands the files over after a reload too. */
export async function useLaunchQueue(page: Page): Promise<void> {
  needsLaunchQueue(page);
  await page.addInitScript((key) => {
    const counter = window as Window & { launchConsumerCount?: number };
    Object.defineProperty(window, "launchQueue", {
      configurable: true,
      value: {
        setConsumer: (consumer: (launch: { files: FileSystemFileHandle[] }) => void) => {
          counter.launchConsumerCount = (counter.launchConsumerCount ?? 0) + 1;
          void (async () => {
            const folder = await navigator.storage.getDirectory();
            const fileNames = JSON.parse(sessionStorage.getItem(key) ?? "[]") as string[];
            consumer({
              files: await Promise.all(fileNames.map((name) => folder.getFileHandle(name))),
            });
          })();
        },
      },
    });
  }, launchedFilesKey);
}

/** How often this page load asked for launched files. */
export function launchConsumerCount(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as Window & { launchConsumerCount?: number }).launchConsumerCount ?? 0,
  );
}

/** Opens the address as the system does with these files; the page is on the app's origin already. */
export async function launchWithFiles(
  page: Page,
  address: string,
  fileNames: readonly string[],
): Promise<void> {
  await page.evaluate(({ key, names }) => sessionStorage.setItem(key, JSON.stringify(names)), {
    key: launchedFilesKey,
    names: fileNames,
  });
  await page.goto(address);
}
