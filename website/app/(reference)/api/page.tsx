import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ApiReferencePage } from "@/components/reference/api-reference-page";
import { pageMetadata } from "@/lib/page-metadata";
import { readApiReference } from "@/lib/reference/api-reference";
import { loadReferenceTexts } from "@/lib/reference/load-reference-files";

export const metadata: Metadata = pageMetadata({
  path: "/api/",
  title: "REST API reference",
  description:
    "Every route of the REST API of your own DBTableSketch server: parameters, answers, error codes and an example for each.",
});

/** The routes of the shown release's API (WS-08.2). */
export default function ApiPage() {
  const { version, openApiText } = loadReferenceTexts();
  // Without the file `scripts/remove-reference-pages.ts` takes away what this renders (WS-08.3).
  if (version === null || openApiText === null) {
    notFound();
  }
  return <ApiReferencePage reference={readApiReference(openApiText)} version={version} />;
}
