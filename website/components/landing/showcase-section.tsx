import type { ShownRelease } from "@/lib/download/shown-release";

import { EditionShowcase } from "./edition-showcase";
import { SectionHeading } from "./section-heading";

/** The real editor, feature by feature, right after the hero. The stage is as wide as the page. */
export function ShowcaseSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section
      id="showcase"
      aria-labelledby="showcase-heading"
      className="scroll-mt-20 overflow-hidden py-14 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4">
        <SectionHeading
          headingId="showcase-heading"
          query="SELECT screenshot FROM editor;"
          title="An ER diagram editor for the whole schema"
          description="Visualize your database schema, and edit it in the same place. These are real screenshots of the Online shop template, its relationship lines colored to match their tables."
        />
      </div>
      <EditionShowcase hasServer={shownRelease !== null} />
    </section>
  );
}
