import { AiSection } from "@/components/landing/ai-section";
import { CompareSection } from "@/components/landing/compare-section";
import { EditionsSection } from "@/components/landing/editions-section";
import { FeaturesSection } from "@/components/landing/features-section";
import { HeroSection } from "@/components/landing/hero-section";
import { HowItWorksSection } from "@/components/landing/how-it-works-section";
import { OpenSourceSection } from "@/components/landing/open-source-section";
import { PresentationSection } from "@/components/landing/presentation-section";
import { QuestionsSection } from "@/components/landing/questions-section";
import { ShowcaseSection } from "@/components/landing/showcase-section";
import { TwoWaysSection } from "@/components/landing/two-ways-section";
import { WorkTogetherSection } from "@/components/landing/work-together-section";
import { WorksWithSection } from "@/components/landing/works-with-section";
import { pageMetadata } from "@/lib/page-metadata";
import { appStructuredData, structuredDataText } from "@/lib/structured-data";
import { loadShownRelease } from "@/lib/download/load-shown-release";

export const metadata = pageMetadata({ path: "/" });

/**
 * The landing page (WS-02, docs/plans/07-site.md): only what works today. First the app itself and
 * what it does, then a server of one's own. Self-hosting and working together on a server show only when
 * the build has a shown release (WS-07.9).
 */
export default function HomePage() {
  const shownRelease = loadShownRelease();
  return (
    <div className="flex flex-col">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: structuredDataText(appStructuredData(shownRelease)) }}
      />
      <HeroSection shownRelease={shownRelease} />
      <ShowcaseSection shownRelease={shownRelease} />
      {shownRelease !== null && <EditionsSection />}
      <HowItWorksSection />
      <TwoWaysSection />
      <AiSection shownRelease={shownRelease} />
      <PresentationSection />
      <WorksWithSection />
      <FeaturesSection />
      {shownRelease !== null && <WorkTogetherSection shownRelease={shownRelease} />}
      {shownRelease !== null && <CompareSection shownRelease={shownRelease} />}
      <QuestionsSection shownRelease={shownRelease} />
      <OpenSourceSection shownRelease={shownRelease} />
    </div>
  );
}
