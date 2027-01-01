import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExamplePageView } from "@/components/examples/example-page-view";
import { examplePages, examplePath } from "@/lib/examples/example-pages";
import { exampleTrail } from "@/lib/examples/example-trail";
import { pageMetadata } from "@/lib/page-metadata";
import { breadcrumbData, structuredDataText } from "@/lib/structured-data";

type ExamplePageProps = {
  params: Promise<{ example: string }>;
};

/** Only the app's templates have a page. */
export const dynamicParams = false;

export function generateStaticParams() {
  return examplePages.map(({ id }) => ({ example: id }));
}

async function shownExamplePage({ params }: ExamplePageProps) {
  const { example } = await params;
  const examplePage = examplePages.find(({ id }) => id === example);
  if (examplePage === undefined) {
    notFound();
  }
  return examplePage;
}

export async function generateMetadata(props: ExamplePageProps): Promise<Metadata> {
  const { id, title, description } = await shownExamplePage(props);
  return pageMetadata({ path: examplePath(id), title, description });
}

/** One finished design: its diagram, its tables, the reasons and the SQL (#1586). */
export default async function Page(props: ExamplePageProps) {
  const examplePage = await shownExamplePage(props);
  const trail = exampleTrail(examplePage);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataText(breadcrumbData(trail)) }}
      />
      <ExamplePageView examplePage={examplePage} trail={trail} />
    </>
  );
}
