/**
 * Where the app is on its site (PUBLIC_BASE_PATH), empty at the root. The steps of the end-to-end
 * tests read the storage's names without a build, so there it is empty too.
 */
export const appBasePath: string = typeof __APP_BASE_PATH__ === "string" ? __APP_BASE_PATH__ : "";
