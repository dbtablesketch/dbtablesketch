// The installed app's code (PG-18), which is not part of the first load. The build's constants are
// read here themselves, so the build for a server and the dev server have none of it (as in
// load-dashboard-start-page.ts).
/** Holds this version's files and loads what registers the worker; undefined where there is none. */
export const loadOfflineApp =
  __APP_MODE__ === "static" && import.meta.env.PROD
    ? async () => {
        const { holdAppFiles, registerOfflineApp } = await import("./register-offline-app.ts");
        holdAppFiles();
        return registerOfflineApp;
      }
    : undefined;
