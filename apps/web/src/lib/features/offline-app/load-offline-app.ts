// The installed app's code (PG-18), which is not part of the first load. The build's constants are
// read here themselves, so the build for a server, the dev server and a build that takes the
// worker back (PG-18.8) have none of it (as in load-dashboard-start-page.ts).
/**
 * Holds this version's files and loads what registers the worker and then offers each new version
 * (PG-18.4); undefined where there is none.
 */
export const loadOfflineApp =
  __HAS_OFFLINE_APP__ && import.meta.env.PROD
    ? async () => {
        const [{ holdAppFiles, registerOfflineApp }, { followNewVersion }] = await Promise.all([
          import("./register-offline-app.ts"),
          import("./follow-new-version.svelte.ts"),
        ]);
        holdAppFiles();
        return async () => {
          const registration = await registerOfflineApp();
          if (registration !== null) {
            followNewVersion(registration);
          }
        };
      }
    : undefined;
