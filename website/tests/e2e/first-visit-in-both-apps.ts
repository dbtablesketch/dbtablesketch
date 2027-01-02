import { firstVisitAnswered } from "../../../apps/web/tests/e2e/first-visit-answered";

/**
 * Where the website and its app keep the answer to the usage analytics (WS-11.2): `usageChoiceName`
 * of `@dbtablesketch/usage-analytics`, repeated here since the Playwright config reads this file.
 * usage-question.spec.ts checks that the site keeps it under this name.
 */
export const usageChoiceEntryName = "dbtablesketch.usage-choice";

/**
 * A browser where new diagrams are saved in the browser (PG-11.4) in the app at the root and in the
 * beta's at /next/, which keeps its preferences under a name of its own
 * (apps/web/src/lib/storage/storage-names.ts). The question of the usage analytics is answered with
 * No thanks in both, so a deployed site with the IDs shows it to no other test and counts none.
 */
export function answeredInBothApps(siteOrigin: string) {
  const { name, value } = firstVisitAnswered;
  return {
    cookies: [],
    origins: [
      {
        origin: siteOrigin,
        localStorage: [
          { name, value },
          { name: `next-${name}`, value },
          { name: usageChoiceEntryName, value: "declined" },
          { name: `next-${usageChoiceEntryName}`, value: "declined" },
        ],
      },
    ],
  };
}
