import type { ShownRelease } from "@/lib/download/shown-release";
import { landingQuestions } from "@/lib/landing/questions";

import { QuestionList } from "./question-list";
import { SectionHeading } from "./section-heading";

/**
 * What people ask before they try the app. Those about a server show only with a release of it
 * (WS-07.9).
 */
export function QuestionsSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section
      id="questions"
      aria-labelledby="questions-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <SectionHeading
        headingId="questions-heading"
        query="SELECT answer FROM questions;"
        title="Questions about the ER diagram tool"
        description="Short answers, each with the page that says more."
      />
      <QuestionList questions={landingQuestions(shownRelease !== null)} />
    </section>
  );
}
