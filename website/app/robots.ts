import type { MetadataRoute } from "next";

import { siteAddress } from "@/lib/site-address";

// Written once at export time as out/robots.txt, which crawlers read at the root of the domain.
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/" }, sitemap: `${siteAddress}/sitemap.xml` };
}
