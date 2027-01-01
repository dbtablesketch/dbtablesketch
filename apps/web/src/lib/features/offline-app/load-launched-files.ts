// What opens the files the system hands over (PG-18.7), loaded only where the browser has a queue for
// them. The build's constant is read here itself, so the build for a server has none of it (as in
// load-offline-app.ts).
import type { LaunchedFilesOptions, LaunchQueue } from "./launched-files.ts";

/** Starts to open launched files; undefined on a server, and nothing happens without the queue. */
export const followLaunchedFiles =
  __APP_MODE__ === "static"
    ? async (options: Omit<LaunchedFilesOptions, "launchQueue">): Promise<void> => {
        const { launchQueue } = window as Window & { launchQueue?: LaunchQueue };
        if (launchQueue) {
          const { openLaunchedFiles } = await import("./launched-files.ts");
          openLaunchedFiles({ ...options, launchQueue });
        }
      }
    : undefined;
