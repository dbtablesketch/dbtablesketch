import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";

import { DbTableSketchLogo } from "@/components/dbtablesketch-logo";
import { GithubStarBadge } from "@/components/github-star-badge";
import { ThemeSwitch } from "@/components/theme-switch";
import { basePath } from "@/lib/base-path";
import { starCountText } from "@/lib/community/star-count-text";
import { repositoryUrl } from "@/lib/community-links";

export { basePath };

/** The app, a separate build at <base>/app/ (scripts/build-pages-site.ts). */
export const appUrl = `${basePath}/app/`;

/** The Download page (WS-07), built only when a release has a manifest (D4 of the download-page plan). */
export const downloadPageUrl = `${basePath}/download/`;

/** The header is as wide as the pages under it (`max-w-6xl`), so their edges line up. */
export const homeLayoutClassName = "[--fd-layout-width:72rem]";

/**
 * Navigation shared by the landing page and the docs, as in SendMock. Every item is a link item,
 * so Fumadocs renders it inside a list item. The layouts pass the stars the build read
 * (`loadStarCount`), since this module is also part of what the browser loads.
 */
export function baseOptions(starCount: number | null): BaseLayoutProps {
  const countText = starCountText(starCount);
  return {
    // Our own light and dark buttons (components/theme-switch.tsx) instead of Fumadocs' switch.
    slots: { themeSwitch: ThemeSwitch },
    nav: {
      title: (
        <>
          <DbTableSketchLogo />
          <span className="font-semibold">DBTableSketch</span>
        </>
      ),
    },
    links: [
      { text: "Docs", url: "/docs" },
      { text: "Changelog", url: "/changelog" },
      // D43: the site's own page, in both versions, as every Sponsor link.
      { text: "Sponsor", url: "/sponsor" },
      // The app is a separate build: an external link is a plain anchor, not a Next route.
      { text: "Open the app", url: appUrl, external: true },
      {
        type: "icon",
        // The label starts with the visible text (WCAG 2.5.3, label in name).
        label: countText === null ? "GitHub" : `GitHub ${countText} stars`,
        text: "GitHub",
        icon: <GithubStarBadge countText={countText} />,
        url: repositoryUrl,
        external: true,
      },
    ],
  };
}
