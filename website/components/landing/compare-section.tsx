import type { ShownRelease } from "@/lib/download/shown-release";
import { comparedFeatureGroups } from "@/lib/landing/feature-comparison";

import { FeatureComparison } from "./feature-comparison";
import { SectionHeading } from "./section-heading";

/** Without JavaScript no group opens, so every row shows and the switch is left out. */
const noScriptStyle = `
tr.comparison-closed { display: table-row; }
.comparison-tools { display: none; }
`;

/** Every feature of both editions, read across (WS-07.9: only with a release of the server). */
export function CompareSection({ shownRelease }: { shownRelease: ShownRelease }) {
  return (
    <section
      id="compare"
      aria-labelledby="compare-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <noscript>
        <style>{noScriptStyle}</style>
      </noscript>
      <SectionHeading
        headingId="compare-heading"
        query="SELECT * FROM browser JOIN self_hosted;"
        title="Every feature, side by side"
        description={`All that works today, in Browser and in Self-Hosted ${shownRelease.version}. Playground is a page of your server where people draw without an account.`}
      />
      <FeatureComparison groups={comparedFeatureGroups(shownRelease.version)} />
    </section>
  );
}
