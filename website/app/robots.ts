import type { MetadataRoute } from "next";

import { siteAddress } from "@/lib/site-address";

// Written once at export time as out/robots.txt. Crawlers read it only at the root of a domain, so
// it counts once the site has its own; until then the domain's own file has to name the sitemap.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${siteAddress}/sitemap.xml` };
}
