// What search engines and link previews read about a page.
import type { Metadata } from "next";

import { pageAddress, siteAddress } from "./site-address";

export const siteTitle = "DBTableSketch: open source ER diagram tool for databases";

/** Under 160 characters, which is about what a search result shows. */
export const siteDescription =
  "Design your database on a canvas or in code. Free, open source ER diagram tool: import SQL dumps, export SQL and migrations. No account needed.";

const previewImage = {
  url: `${siteAddress}/social-preview.png`,
  width: 1200,
  height: 630,
  alt: "DBTableSketch: design your database on a canvas or in code",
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
    openGraph: {
      type: "website",
      siteName: "DBTableSketch",
      title: title ?? siteTitle,
      description,
      url: address,
      images: [previewImage],
    },
  };
}
