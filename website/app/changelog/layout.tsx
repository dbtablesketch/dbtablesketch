import { HomeLayout } from "fumadocs-ui/layouts/home";
import type { ReactNode } from "react";

import { SiteFooter } from "@/components/site-footer";
import { loadStarCount } from "@/lib/community/star-count";
import { baseOptions, homeLayoutClassName } from "@/lib/layout.shared";

export default function ChangelogLayout({ children }: { children: ReactNode }) {
  return (
    <HomeLayout {...baseOptions(loadStarCount())} className={homeLayoutClassName}>
      {children}
      <SiteFooter />
    </HomeLayout>
  );
}
