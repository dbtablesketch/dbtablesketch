import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SearchPageView } from "@/components/search-pages/search-page-view";
import { pageMetadata } from "@/lib/page-metadata";
import { searchPages } from "@/lib/search-pages/search-pages";
import { breadcrumbData, structuredDataText } from "@/lib/structured-data";

type SearchPageProps = {
  params: Promise<{ searchPage: string }>;
};

/** Only the paths of `searchPages` exist; the site's other pages have folders of their own. */
export const dynamicParams = false;

export function generateStaticParams() {
  return searchPages.map(({ path }) => ({ searchPage: path.slice(1, -1) }));
}

async function shownSearchPage({ params }: SearchPageProps) {
  const { searchPage: pathPart } = await params;
  const searchPage = searchPages.find(({ path }) => path === `/${pathPart}/`);
  if (searchPage === undefined) {
    notFound();
  }
  return searchPage;
}

export async function generateMetadata(props: SearchPageProps): Promise<Metadata> {
  const { path, title, description } = await shownSearchPage(props);
  return pageMetadata({ path, title, description });
}

/** A page for one thing people search for (#1586), all in one layout. */
export default async function Page(props: SearchPageProps) {
  const searchPage = await shownSearchPage(props);
  const trail = [
    { name: "DBTableSketch", path: "/" },
    { name: searchPage.name, path: searchPage.path },
  ];
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataText(breadcrumbData(trail)) }}
      />
      <SearchPageView searchPage={searchPage} />
    </>
  );
}
