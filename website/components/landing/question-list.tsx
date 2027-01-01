import { ChevronRightIcon } from "lucide-react";

import type { LandingQuestion } from "@/lib/landing/questions";

import { DocsLinks } from "./docs-links";
import { tintStyle } from "./table-tint";

/**
 * Questions with their answers, closed at first. The answers are in the page from the beginning and
 * open without JavaScript, so a search engine reads them too.
 */
export function QuestionList({ questions }: { questions: readonly LandingQuestion[] }) {
  return (
    <div className="mt-8 divide-y overflow-hidden rounded-2xl border bg-fd-card shadow-lg sm:mt-10">
      {questions.map((question) => (
        <details key={question.id} data-question={question.id} className="group/question">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 bg-fd-muted/50 px-3 py-3 transition-colors hover:bg-fd-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blueprint sm:px-5 [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-fd-muted-foreground group-open/question:rotate-90 motion-safe:transition-transform"
            />
            <h3 className="font-display text-sm font-semibold sm:text-base">{question.question}</h3>
          </summary>
          <div className="border-t px-4 py-4 sm:px-11 sm:py-5">
            <p className="max-w-3xl text-sm text-fd-muted-foreground sm:text-base">
              {question.answer}
            </p>
            <DocsLinks
              links={[{ docsPath: question.docsPath, label: question.docsLabel }]}
              tint={tintStyle("blue")}
            />
          </div>
        </details>
      ))}
    </div>
  );
}
