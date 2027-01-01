// The IDs of Google Tag Manager and Google Analytics that the published site is built with (WS-11.1).
// Only a deploy gets them, from the repository's variables (website.yml). One that is missing or of
// another form, such as `not-set`, counts as none, and then neither build is told of the other.
import { type GoogleIds, googleIdsOf } from "../packages/usage-analytics/src/google-ids";

/** Both IDs from the environment of this process, or null. */
export function googleIdsFromEnvironment(
  environment: Record<string, string | undefined> = process.env,
): GoogleIds | null {
  return googleIdsOf(environment.GOOGLE_TAG_MANAGER_ID, environment.GOOGLE_ANALYTICS_ID);
}

/** The variables a build reads them from: `NEXT_PUBLIC_` for the website, `PUBLIC_` for the app. */
export function googleIdsEnvironment(
  prefix: "NEXT_PUBLIC_" | "PUBLIC_",
  googleIds: GoogleIds | null,
): Record<string, string> {
  return googleIds === null
    ? {}
    : {
        [`${prefix}GOOGLE_TAG_MANAGER_ID`]: googleIds.containerId,
        [`${prefix}GOOGLE_ANALYTICS_ID`]: googleIds.measurementId,
      };
}
