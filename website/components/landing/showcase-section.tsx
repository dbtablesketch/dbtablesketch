import { showcaseSlides } from "@/lib/landing/showcase-slides";

import { FeatureShowcase } from "./feature-showcase";
import { SectionHeading } from "./section-heading";

/** The real editor, feature by feature, right after the hero. The stage is as wide as the page. */
export function ShowcaseSection() {
  return (
    <section
      id="showcase"
      aria-labelledby="showcase-heading"
      className="scroll-mt-20 overflow-hidden border-b py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4">
        <SectionHeading
          headingId="showcase-heading"
          query="SELECT screenshot FROM editor;"
          title="See it at work"
          description="Real screenshots of the editor with the Online shop template, its relationship lines colored to match their tables."
        />
      </div>
      <FeatureShowcase
        showcaseId="showcase"
        slides={showcaseSlides}
        tabListName="Features of the editor"
        demoName="the slides"
        tabListClassName="grid-cols-4 sm:grid-cols-7"
      />
    </section>
  );
}
