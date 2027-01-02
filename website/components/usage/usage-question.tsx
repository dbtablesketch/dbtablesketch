"use client";

import type { UsageChoice } from "@dbtablesketch/usage-analytics";
import Link from "next/link";

import { buttonClassName } from "@/components/control-styles";
import { cn } from "@/lib/utils";

/**
 * The one question of the website and the app (WS-11.2). It sticks to the bottom of the window and
 * has its own place after the footer, so whatever it stands over can be scrolled clear of it. Both
 * answers look the same, and nothing moves.
 */
export function UsageQuestion({ onAnswer }: { onAnswer: (choice: UsageChoice) => void }) {
  const answerClassName = cn(buttonClassName("secondary"), "flex-1 sm:flex-none sm:min-w-28");
  return (
    <section
      aria-label="Counting visits"
      data-usage-question=""
      className="sticky bottom-0 z-30 border-t bg-fd-card text-fd-card-foreground shadow-lg"
    >
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <p>
          May we count which pages and tools you use, with Google Analytics and its cookies?{" "}
          <Link href="/privacy" className="underline underline-offset-4 hover:text-blueprint">
            What is counted
          </Link>
        </p>
        <div className="flex shrink-0 gap-2">
          <button type="button" className={answerClassName} onClick={() => onAnswer("accepted")}>
            Accept
          </button>
          <button type="button" className={answerClassName} onClick={() => onAnswer("declined")}>
            No thanks
          </button>
        </div>
      </div>
    </section>
  );
}
