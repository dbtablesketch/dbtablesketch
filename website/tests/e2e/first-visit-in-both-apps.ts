import { firstVisitAnswered } from "../../../apps/web/tests/e2e/first-visit-answered";

/**
 * A browser where the first-visit question (PG-11.4) is answered in the app at the root and in the
 * beta's at /next/, which keeps its answer under a name of its own
 * (apps/web/src/lib/storage/storage-names.ts).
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
        ],
      },
    ],
  };
}
