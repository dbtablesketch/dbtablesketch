import { HeartIcon, MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";

import { buttonClassName } from "@/components/control-styles";
import { basePath } from "@/lib/base-path";
import {
  bugReportUrl,
  discussionsUrl,
  featureRequestUrl,
  maintainerLinkedInUrl,
  repositoryUrl,
  supportAddress,
} from "@/lib/community-links";
import { pageMetadata } from "@/lib/page-metadata";
import { sponsors } from "@/lib/sponsors/sponsors";

export const metadata: Metadata = pageMetadata({
  path: "/sponsor/",
  title: "Sponsor",
  description:
    "DBTableSketch is free with every feature. What sponsors pay for, how to become one, and how to help without money.",
});

const linkClassName = "text-blueprint underline underline-offset-4";
const headingClassName = "text-2xl font-semibold tracking-tight";

const waysWithoutMoney = [
  {
    href: repositoryUrl,
    label: "Star it on GitHub",
    reason: "so that other people find it",
  },
  {
    href: bugReportUrl,
    label: "Report a problem",
    reason: "above all when your own schema does not import as it should",
  },
  {
    href: featureRequestUrl,
    label: "Say what is missing",
    reason: "or give a thumbs up to somebody who has said it already",
  },
  {
    href: `${discussionsUrl}/categories/show-and-tell`,
    label: "Show what you have designed",
    reason: "others learn from it",
  },
];

/**
 * Where every Sponsor link leads: the site's own and the app's (D43). So a link in a version that is
 * out always works, and what is said about sponsors changes here alone. Without an address it
 * leads to the maintainer, who answers on LinkedIn (owner, 2027-01-02).
 */
export default function SponsorPage() {
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-10 px-4 pt-12 pb-16 leading-7 sm:pt-16">
      <header className="grid gap-3">
        <h1 className="text-4xl font-bold tracking-tight">Help keep DBTableSketch going</h1>
        <p className="text-fd-muted-foreground sm:text-lg">
          Every feature is free for everybody, and that does not change. Sponsors help to keep the
          project alive, and so does help that costs nothing.
        </p>
      </header>
      <section className="grid gap-3" data-testid="sponsor-now">
        <h2 className={headingClassName}>Become a sponsor</h2>
        {supportAddress === null ? (
          <>
            <p>
              We plan to take sponsors at Open Collective, where everybody can see what comes in and
              what it is spent on. Our page there is not ready yet.
            </p>
            <p>
              Would you or your company like to sponsor DBTableSketch from the beginning? Write to
              its maintainer, MD. Shibbir Ahmed, on LinkedIn.
            </p>
            <a
              href={maintainerLinkedInUrl}
              className={`${buttonClassName("primary", "large")} justify-self-start`}
            >
              <MessageCircleIcon aria-hidden="true" className="size-4" />
              Write on LinkedIn
            </a>
          </>
        ) : (
          <>
            <p>
              People and companies can both be sponsors, once or every month, with any amount. You
              can stop at any time.
            </p>
            <a
              href={supportAddress}
              className={`${buttonClassName("primary", "large")} justify-self-start`}
            >
              <HeartIcon aria-hidden="true" className="size-4" />
              Sponsor DBTableSketch
            </a>
          </>
        )}
      </section>
      <section className="grid gap-3">
        <h2 className={headingClassName}>What sponsors get</h2>
        <p>
          Your name, or the name and logo of your company or brand, with a link to your page. It
          stands here on the website and in the README on GitHub, which is the first thing people
          see of the project. It stays for as long as you are a sponsor, and only if you want to be
          named.
        </p>
        <p>There is no feature to unlock: everybody has all of them.</p>
      </section>
      <section className="grid gap-3" data-testid="sponsors">
        <h2 className={headingClassName}>Our sponsors</h2>
        {sponsors.length === 0 ? (
          <p>Nobody yet. You can be the first.</p>
        ) : (
          <ul className="flex flex-wrap items-center gap-x-8 gap-y-4">
            {sponsors.map(({ name, url, logoFileName }) => (
              <li key={url}>
                <a href={url} rel="sponsored noopener" className={linkClassName}>
                  {logoFileName === undefined ? (
                    name
                  ) : (
                    <img
                      src={`${basePath}/sponsors/${logoFileName}`}
                      alt={name}
                      className="h-10 w-auto"
                    />
                  )}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="grid gap-3">
        <h2 className={headingClassName}>What the money is for</h2>
        <ul className="grid list-disc gap-2 pl-5">
          <li>The domain of this website</li>
          <li>The tools and services behind the development</li>
          <li>The time that goes into new features, fixes and answers</li>
        </ul>
      </section>
      <section className="grid gap-3">
        <h2 className={headingClassName}>Help without money</h2>
        <ul className="grid list-disc gap-2 pl-5">
          {waysWithoutMoney.map(({ href, label, reason }) => (
            <li key={href}>
              <a href={href} className={linkClassName}>
                {label}
              </a>
              , {reason}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
