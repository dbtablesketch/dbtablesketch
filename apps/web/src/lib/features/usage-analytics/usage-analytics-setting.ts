// Whether a build of the app has the usage analytics (WS-11.1), read by vite.config.ts.
import type { GoogleIds } from "@dbtablesketch/usage-analytics";

import type { AppMode } from "#lib/app-mode.ts";

type AppBuild = {
  /** Vite's command: the dev server never counts. */
  command: "build" | "serve";
  appMode: AppMode;
  /** From PUBLIC_GOOGLE_TAG_MANAGER_ID and PUBLIC_GOOGLE_ANALYTICS_ID, which only a deploy sets. */
  googleIds: GoogleIds | null;
};

/** The IDs the build counts with; null for a server's build, whatever its environment says. */
export function googleIdsOfBuild({ command, appMode, googleIds }: AppBuild): GoogleIds | null {
  return command === "build" && appMode === "static" ? googleIds : null;
}
