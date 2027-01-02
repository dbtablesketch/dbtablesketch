// What search engines and link previews read about a page.
import type { Metadata } from "next";

import { pageAddress, siteAddress } from "./site-address";
import { siteChannel } from "./site-channel";

export const siteTitle = "Free Online ER Diagram Tool, Open Source | DBTableSketch";

/** Under 160 characters, which is about what a search result shows. */
export const siteDescription =
  "Draw a database diagram online, or write it in DBML. Turn SQL into an ER diagram, export SQL and migrations. Free, open source, no account needed.";

const previewImage = {
  url: `${siteAddress}/social-preview.png`,
  width: 1200,
  height: 630,
  alt: "DBTableSketch: design your database on a canvas or in code",
};

/**
 * Lets a search result show a large picture and as much text as it likes. It stands on each page and
 * not in the layout, where the page for a missing address would get it beside its own `noindex`. The
 * beta's pages have none, since the layout keeps them out of search results (WS-04.4).
 */
const searchResultRobots: Metadata["robots"] = {
  index: true,
  follow: true,
  "max-image-preview": "large",
  "max-snippet": -1,
  "max-video-preview": -1,
};

/**
 * A page's title and description, and the one address it is known by, so the same page under
 * another domain counts as this one. Without a title it is the site's own page.
 */
export function pageMetadata({
  path,
  title,
  description = siteDescription,
}: {
  path: string;
  title?: string;
  description?: string;
}): Metadata {
  const address = pageAddress(path);
  return {
    ...(title === undefined ? {} : { title }),
    description,
    alternates: { canonical: address },
    ...(siteChannel() === "beta" ? {} : { robots: searchResultRobots }),
    openGraph: {
      type: "website",
      siteName: "DBTableSketch",
      locale: "en_US",
      // As the page's <title> has it (app/layout.tsx): "Import" alone says nothing in a chat.
      title: title === undefined ? siteTitle : `${title} | DBTableSketch`,
      description,
      url: address,
      images: [previewImage],
    },
  };
}
