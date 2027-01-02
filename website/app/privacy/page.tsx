import type { Metadata } from "next";
import type { ReactNode } from "react";

import { UsageChoice } from "@/components/usage/usage-analytics";
import { discussionsUrl } from "@/lib/community-links";
import { pageMetadata } from "@/lib/page-metadata";
import { siteUsageSettings } from "@/lib/usage/site-usage-settings";

export const metadata: Metadata = pageMetadata({
  path: "/privacy/",
  title: "Privacy",
  description:
    "What the DBTableSketch website and its app count about your visit, what they never send, and how to change your choice.",
});

function Section({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-2xl font-semibold tracking-tight">{heading}</h2>
      {children}
    </section>
  );
}

const listClassName = "grid list-disc gap-2 pl-5";
const linkClassName = "text-blueprint underline underline-offset-4";

function SelfHostedSection() {
  return (
    <Section heading="On your own server">
      <p>
        DBTableSketch on a server of your own, Self-Hosted, has nothing of this: it never asks, and
        it sends nothing to Google.
      </p>
    </Section>
  );
}

/** What is counted, with what, and the choice (WS-11.6): only what this build of the site has. */
export default function PrivacyPage() {
  const usageSettings = siteUsageSettings();
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-10 px-4 pt-12 pb-16 leading-7 sm:pt-16">
      <header className="grid gap-3">
        <h1 className="text-4xl font-bold tracking-tight">Privacy</h1>
        <p className="text-fd-muted-foreground sm:text-lg">
          {usageSettings === null
            ? "This website and its app do not use Google Analytics: they ask you nothing and set no cookies for it."
            : "This website and its app count which pages and tools people use, but only if you agree. Until then nothing is asked of Google and no cookie is set."}
        </p>
      </header>
      {usageSettings !== null && (
        <>
          <Section heading="Your choice">
            <UsageChoice storageName={usageSettings.storageName} />
            <p className="text-fd-muted-foreground">
              It holds for the website and the app in this browser, which keeps it. When you stop,
              counting ends at once and the cookies are deleted.
            </p>
          </Section>
          <Section heading="What is counted">
            <ul className={listClassName}>
              <li>The page or tool you open, by a name from a fixed list.</li>
              <li>
                What you do in the app, also from a fixed list: for example that a diagram was
                exported, and as which format.
              </li>
              <li>The website that led you here, without the page you were on.</li>
              <li>
                What Google Analytics adds by itself: when you visit, your browser, device and
                language, and roughly where you are, such as the city, which Google works out from
                your IP address.
              </li>
            </ul>
          </Section>
          <Section heading="What is never sent">
            <ul className={listClassName}>
              <li>Your diagrams: no name, no table, no note, nothing you draw or write.</li>
              <li>The address of a diagram, or what follows ? or # in any address.</li>
              <li>The text of an error.</li>
            </ul>
          </Section>
          <Section heading="Who counts, and with which cookies">
            <p>
              We use Google Analytics, which Google Tag Manager loads. Advertising is off. Google
              Analytics sets two cookies, which tell one visitor from another and last up to two
              years:
            </p>
            <ul className={listClassName}>
              <li>
                <code>_ga</code>
              </li>
              <li>
                <code>{`_ga_${usageSettings.googleIds.measurementId.replace(/^G-/, "")}`}</code>
              </li>
            </ul>
            <p>
              <a
                className={linkClassName}
                href="https://policies.google.com/technologies/partner-sites"
              >
                How Google uses this data
              </a>
            </p>
          </Section>
        </>
      )}
      <SelfHostedSection />
      <p>
        Questions?{" "}
        <a className={linkClassName} href={discussionsUrl}>
          Ask us on GitHub
        </a>
        .
      </p>
    </div>
  );
}
