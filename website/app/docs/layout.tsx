import { GitHubLogoIcon } from "@radix-ui/react-icons";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { LinkItemType } from "fumadocs-ui/layouts/shared";
import { BugIcon, LightbulbIcon } from "lucide-react";
import type { ReactNode } from "react";

import { DocsVersionSwitch } from "@/components/docs-version-switch";
import { bugReportUrl, featureRequestUrl, repositoryUrl } from "@/lib/community-links";
import { loadStarCount } from "@/lib/community/star-count";
import { baseOptions, basePath } from "@/lib/layout.shared";
import { loadReferencePages } from "@/lib/reference/reference-pages";
import { otherDocsPages, siteChannel } from "@/lib/site-channel";
import { source } from "@/lib/source";

/** Small sidebar icons; `!` beats the link's own `[&_svg]:size-4.5`. */
const sidebarIconClassName = "size-3.5!";

/** GitHub and the feedback forms as icons in the docs sidebar footer, as in SendMock. */
const sidebarIconLinks: LinkItemType[] = [
  {
    type: "icon",
    label: "DBTableSketch on GitHub",
    text: "GitHub",
    icon: <GitHubLogoIcon className={sidebarIconClassName} />,
    url: repositoryUrl,
    external: true,
  },
  {
    type: "icon",
    label: "Request a feature",
    text: "Request a feature",
    icon: <LightbulbIcon className={sidebarIconClassName} />,
    url: featureRequestUrl,
    external: true,
  },
  {
    type: "icon",
    label: "Report a bug",
    text: "Report a bug",
    icon: <BugIcon className={sidebarIconClassName} />,
    url: bugReportUrl,
    external: true,
  },
];

/**
 * Header links the docs sidebar leaves out: the page tree already is the docs and ends with the
 * changelog (docs/wiki/meta.json), and GitHub sits with the icons below.
 */
const linksTheSidebarAlreadyHas = new Set<string | undefined>([
  repositoryUrl,
  "/docs",
  "/changelog",
]);

/**
 * The reference pages the site has (WS-08.3), looking like the sidebar's other links. They are plain
 * links, since a Next link would load the whole of such a page, which is large, from every docs page.
 */
function referenceLinks(): LinkItemType[] {
  return loadReferencePages().map(({ name, path }) => ({
    type: "custom",
    children: (
      <a
        href={`${basePath}${path}`}
        className="flex items-center rounded-lg p-2 text-fd-muted-foreground transition-colors hover:bg-fd-accent/50 hover:text-fd-accent-foreground/80"
      >
        {name}
      </a>
    ),
  }));
}

export default function Layout({ children }: { children: ReactNode }) {
  const sharedOptions = baseOptions(loadStarCount());
  const channel = siteChannel();

  return (
    <DocsLayout
      tree={source.getPageTree()}
      {...sharedOptions}
      sidebar={
        channel === null
          ? undefined
          : { banner: <DocsVersionSwitch channel={channel} otherDocsPages={otherDocsPages()} /> }
      }
      links={[
        ...(sharedOptions.links ?? []).filter(
          (linkItem) => !("url" in linkItem && linksTheSidebarAlreadyHas.has(linkItem.url)),
        ),
        ...referenceLinks(),
        ...sidebarIconLinks,
      ]}
    >
      {children}
    </DocsLayout>
  );
}
