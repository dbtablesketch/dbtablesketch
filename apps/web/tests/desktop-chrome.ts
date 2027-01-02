// The desktop browser of the end-to-end tests. Playwright's "Desktop Chrome" says it runs on Windows
// wherever it runs, and the app writes its shortcuts as the browser's system does (⌘ on a Mac). So on
// Windows and macOS (platforms.yml) the browser says what it is, and the tests meet what people see.
import { devices } from "@playwright/test";

const describedChrome = devices["Desktop Chrome"];

export const desktopChrome =
  process.platform === "linux" ? describedChrome : { ...describedChrome, userAgent: undefined };

/** Edge, which only Windows brings along: a browser of its own for linked files and installed apps. */
export const desktopEdge = { ...desktopChrome, channel: "msedge" };
export const hasEdge = process.platform === "win32";
