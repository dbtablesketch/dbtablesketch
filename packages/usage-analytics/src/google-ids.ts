// The two IDs, apart from what loads the container, since the scripts that build the site read them
// too and have no browser.

/** The container (`GTM-...`) and the measurement ID of Google Analytics (`G-...`). */
export type GoogleIds = { containerId: string; measurementId: string };

/** Both IDs, or null when one is missing or has another form, such as `not-set` (WS-11.1). */
export function googleIdsOf(
  containerId: string | undefined,
  measurementId: string | undefined,
): GoogleIds | null {
  if (!/^GTM-[A-Z0-9]+$/.test(containerId ?? "") || !/^G-[A-Z0-9]+$/.test(measurementId ?? "")) {
    return null;
  }
  return { containerId: containerId!, measurementId: measurementId! };
}
