// What the landing page says about the app in schema.org's words, for search engines. Only facts
// the page shows too: no ratings, no invented numbers.
import { repositoryUrl } from "./community-links";
import type { ShownRelease } from "./download/shown-release";
import { siteDescription } from "./page-metadata";
import { pageAddress, siteAddress } from "./site-address";

export function appStructuredData(shownRelease: Pick<ShownRelease, "version"> | null) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteAddress}/#website`,
        name: "DBTableSketch",
        url: pageAddress("/"),
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteAddress}/#app`,
        name: "DBTableSketch",
        description: siteDescription,
        url: pageAddress("/"),
        image: `${siteAddress}/social-preview.png`,
        applicationCategory: "DeveloperApplication",
        operatingSystem:
          shownRelease === null ? "Any, in the browser" : "Any, in the browser; Docker",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        license: "https://www.apache.org/licenses/LICENSE-2.0",
        sameAs: [repositoryUrl],
        ...(shownRelease === null
          ? {}
          : { softwareVersion: shownRelease.version, downloadUrl: pageAddress("/download/") }),
      },
    ],
  };
}

/** As text for a script element; `<` is escaped, so no value can end the element. */
export function structuredDataText(data: object): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}
