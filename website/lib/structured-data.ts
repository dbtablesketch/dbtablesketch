// What the landing page says about the app in schema.org's words, for search engines. Only facts
// the page shows too: no ratings, no invented numbers.
import { repositoryUrl } from "./community-links";
import type { DocsTrailStep } from "./docs/docs-trail";
import type { ShownRelease } from "./download/shown-release";
import { namesInSentence, supportedDatabases } from "./landing/product-facts";
import { siteDescription } from "./page-metadata";
import { pageAddress, siteAddress } from "./site-address";

const databaseNames = namesInSentence(supportedDatabases, "and");

/** What the app does today, with and without a server, as the page's sections say it. */
const appFeatures: readonly string[] = [
  "ER diagram editor on a canvas",
  "DBML editor that follows the canvas, and the canvas follows it",
  `SQL to ER diagram for ${databaseNames}`,
  "Import of a Rails schema.rb",
  `SQL export for ${databaseNames}`,
  "Laravel and AdonisJS migrations",
  "Data dictionary as a PDF, and diagrams as images",
  "Review of the changes an AI suggests before they are applied",
  "Version history",
];

/** Two of the showcase's pictures, in public/landing. */
const screenshotFiles: readonly string[] = ["canvas-light.webp", "code-light.webp"];

const projectId = `${siteAddress}/#project`;

export function appStructuredData(shownRelease: Pick<ShownRelease, "version"> | null) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${siteAddress}/#website`,
        name: "DBTableSketch",
        url: pageAddress("/"),
        publisher: { "@id": projectId },
      },
      {
        // A project in schema.org's words is a kind of organization: there is no company behind it.
        "@type": "Project",
        "@id": projectId,
        name: "DBTableSketch",
        url: pageAddress("/"),
        logo: `${siteAddress}/icon1.png`,
        sameAs: [repositoryUrl],
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${siteAddress}/#app`,
        name: "DBTableSketch",
        description: siteDescription,
        url: pageAddress("/"),
        image: `${siteAddress}/social-preview.png`,
        screenshot: screenshotFiles.map((fileName) => `${siteAddress}/landing/${fileName}`),
        featureList: appFeatures,
        applicationCategory: "DeveloperApplication",
        operatingSystem:
          shownRelease === null ? "Any, in the browser" : "Any, in the browser; Docker",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        license: "https://www.apache.org/licenses/LICENSE-2.0",
        sameAs: [repositoryUrl],
        publisher: { "@id": projectId },
        ...(shownRelease === null
          ? {}
          : { softwareVersion: shownRelease.version, downloadUrl: pageAddress("/download/") }),
      },
    ],
  };
}

/** Where a docs page or a search page is, from the site's start page down to the page itself. */
export function breadcrumbData(trail: readonly DocsTrailStep[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map(({ name, path }, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name,
      item: pageAddress(path),
    })),
  };
}

/** As text for a script element; `<` is escaped, so no value can end the element. */
export function structuredDataText(data: object): string {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}
