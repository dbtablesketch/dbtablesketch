import { createRelativeLink } from "fumadocs-ui/mdx";
import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  EditOnGitHub,
} from "fumadocs-ui/layouts/docs/page";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { createDocsLink, getMDXComponents } from "@/components/mdx";
import { repositoryUrl } from "@/lib/community-links";
import { docsTrail } from "@/lib/docs/docs-trail";
import { pageMetadata } from "@/lib/page-metadata";
import { source } from "@/lib/source";
import { docsBreadcrumbData, structuredDataText } from "@/lib/structured-data";

type DocsPageProps = {
  params: Promise<{ slug?: string[] }>;
};

export default async function Page({ params }: DocsPageProps) {
  const { slug } = await params;
  const docsPage = source.getPage(slug);
  if (!docsPage) {
    notFound();
  }

  const MdxContent = docsPage.data.body;
  const trail = docsTrail(docsPage.url, source.getPageTree());

  return (
    <DocsPage toc={docsPage.data.toc} full={docsPage.data.full}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataText(docsBreadcrumbData(trail)) }}
      />
      <DocsTitle>{docsPage.data.title}</DocsTitle>
      <DocsDescription>{docsPage.data.description}</DocsDescription>
      <DocsBody>
        <MdxContent
          components={getMDXComponents({
            a: createDocsLink(createRelativeLink(source, docsPage)),
          })}
        />
      </DocsBody>
      {/* The page's source in docs/wiki/, where every docs change is made. */}
      <EditOnGitHub href={`${repositoryUrl}/blob/develop/docs/wiki/${docsPage.path}`} />
    </DocsPage>
  );
}

export function generateStaticParams() {
  return source.generateParams();
}

export async function generateMetadata({ params }: DocsPageProps): Promise<Metadata> {
  const { slug } = await params;
  const docsPage = source.getPage(slug);
  if (!docsPage) {
    notFound();
  }
  return pageMetadata({
    path: docsPage.url,
    title: docsPage.data.searchTitle ?? docsPage.data.title,
    description: docsPage.data.description,
  });
}
