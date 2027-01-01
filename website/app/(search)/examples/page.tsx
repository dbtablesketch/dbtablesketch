import type { Metadata } from "next";

import { ExamplesOverview } from "@/components/examples/examples-overview";
import { examplesOverview } from "@/lib/examples/example-pages";
import { examplesTrail } from "@/lib/examples/example-trail";
import { pageMetadata } from "@/lib/page-metadata";
import { breadcrumbData, structuredDataText } from "@/lib/structured-data";

const { path, title, description } = examplesOverview;

export const metadata: Metadata = pageMetadata({ path, title, description });

/** The finished designs to look at and open (#1586). */
export default function Page() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataText(breadcrumbData(examplesTrail)) }}
      />
      <ExamplesOverview />
    </>
  );
}
