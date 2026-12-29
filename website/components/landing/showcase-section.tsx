import type { ShownRelease } from "@/lib/download/shown-release";

import { EditionShowcase } from "./edition-showcase";
import { SectionHeading } from "./section-heading";

/** The real editor, feature by feature, right after the hero. The stage is as wide as the page. */
export function ShowcaseSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section
      id="showcase"
      aria-labelledby="showcase-heading"
      className="scroll-mt-20 overflow-hidden border-b py-14 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4">
        <SectionHeading
          headingId="showcase-heading"
          query="SELECT screenshot FROM editor;"
          title="See it at work"
          description="Real screenshots of the editor with the Online shop template, its relationship lines colored to match their tables."
        />
      </div>
      <EditionShowcase hasServer={shownRelease !== null} />
    </section>
  );
}
