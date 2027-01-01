"use client";

import { SparklesIcon } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type ReactNode, useRef } from "react";

import { basePath } from "@/lib/base-path";
import {
  aiPhoneFrameRatio,
  aiQuestion,
  aiScreenshotSize,
  type AiStep,
  aiSteps,
} from "@/lib/landing/ai-steps";
import { cn } from "@/lib/utils";

import { DemoPlayButton, useDemoPlayback } from "./demo-playback";

/** Any chat: the question with the schema, and an answer with changes. Drawn, not a screenshot. */
function ChatPicture() {
  return (
    <div className="flex size-full flex-col justify-center gap-3 bg-fd-background p-3 max-[359px]:gap-2 max-[359px]:p-2 sm:gap-6 sm:p-10">
      <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-blueprint px-3.5 py-2.5 text-[13px] leading-5 max-[359px]:text-xs max-[359px]:leading-4 text-fd-background sm:max-w-md sm:px-4 sm:py-3 sm:text-base">
        {aiQuestion}
        <span className="mt-1.5 block font-mono text-[11px] sm:text-xs">
          + your schema, 18 tables
        </span>
      </div>
      <div className="flex max-w-[95%] items-start gap-2 sm:max-w-xl sm:gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--table-blue) text-fd-background sm:size-9">
          <SparklesIcon aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 rounded-2xl rounded-tl-sm border bg-fd-card px-3.5 py-2.5 text-[13px] leading-5 max-[359px]:text-xs max-[359px]:leading-4 sm:px-4 sm:py-3 sm:text-base">
          <p>
            You need two tables: <b>gift_cards</b>, and <b>gift_card_uses</b> for what each order
            takes from a card.
          </p>
          <pre className="mt-2 overflow-hidden rounded-lg border bg-fd-background p-2 font-mono text-[9px] leading-[14px] sm:mt-3 sm:p-3 sm:text-xs sm:leading-5">
            {
              '{ "version": 1, "ops": [\n  { "op": "table.add", … },\n  { "op": "table.add", … },\n  { "op": "column.add", … },\n  { "op": "relationship.add", … }\n] }'
            }
          </pre>
        </div>
      </div>
    </div>
  );
}

/** Where the whole screenshot lies around the frame, so the frame shows its crop on phones. */
function phoneCropStyle({ left, top, width }: NonNullable<AiStep["phoneCrop"]>): CSSProperties {
  const height = width / aiPhoneFrameRatio;
  return {
    "--crop-width": `${(aiScreenshotSize.width / width) * 100}%`,
    "--crop-left": `${(-left / width) * 100}%`,
    "--crop-top": `${(-top / height) * 100}%`,
  } as CSSProperties;
}

function StepPicture({ step, isShown }: { step: AiStep; isShown: boolean }) {
  if (step.screenshot === null) {
    return <ChatPicture />;
  }
  return (["light", "dark"] as const).map((theme) => (
    // A plain image: the site is a static export with no image service.
    <img
      key={theme}
      src={`${basePath}/landing/${step.screenshot}-${theme}.webp`}
      width={aiScreenshotSize.width}
      height={aiScreenshotSize.height}
      loading="lazy"
      decoding="async"
      alt={isShown ? step.imageDescription : ""}
      className={cn(
        "h-auto w-full max-w-none max-sm:absolute max-sm:top-(--crop-top) max-sm:left-(--crop-left) max-sm:w-(--crop-width)",
        theme === "light" ? "block dark:hidden" : "hidden dark:block",
      )}
      style={step.phoneCrop === null ? undefined : phoneCropStyle(step.phoneCrop)}
    />
  ));
}

/**
 * Take to your AI in four steps that follow each other: the picture on one side, the steps on the
 * other, under `children`. It stops at the step a visitor picks; with reduced motion on it stands on the review.
 */
export function AiDemo({ children }: { children: ReactNode }) {
  const { container, frame, frameIndex, isPlaying, isRunning, togglePlaying, goTo } =
    useDemoPlayback(aiSteps, { startIndex: 2, firstWaitMs: aiSteps[2]!.durationMs });
  const stepButtons = useRef<(HTMLButtonElement | null)[]>([]);

  const onStepKeyDown = (event: KeyboardEvent) => {
    const lastIndex = aiSteps.length - 1;
    const nextIndexes: Record<string, number> = {
      ArrowUp: frameIndex === 0 ? lastIndex : frameIndex - 1,
      ArrowLeft: frameIndex === 0 ? lastIndex : frameIndex - 1,
      ArrowDown: (frameIndex + 1) % aiSteps.length,
      ArrowRight: (frameIndex + 1) % aiSteps.length,
      Home: 0,
      End: lastIndex,
    };
    const nextIndex = nextIndexes[event.key];
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    goTo(nextIndex);
    stepButtons.current[nextIndex]?.focus();
  };

  return (
    <div
      ref={container}
      data-ai-demo={isPlaying ? "playing" : "paused"}
      className="relative mt-8 grid grid-cols-1 items-center gap-6 sm:mt-10 lg:grid-cols-[1fr_20rem] lg:gap-8"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-24 -inset-y-20 opacity-10"
        style={{
          background: "radial-gradient(50% 50% at 40% 50%, var(--table-blue), transparent)",
        }}
      />
      <div
        id="ai-step-panel"
        role="tabpanel"
        aria-labelledby={`ai-step-${frame.id}`}
        className="relative aspect-[7/8] overflow-hidden rounded-2xl border bg-fd-background shadow-2xl sm:aspect-[2160/1290]"
      >
        {aiSteps.map((step, index) => (
          <div
            key={step.id}
            aria-hidden={index !== frameIndex}
            className={cn(
              "absolute inset-0 motion-safe:transition-opacity motion-safe:duration-500",
              index === frameIndex ? "opacity-100" : "invisible opacity-0",
            )}
          >
            <StepPicture step={step} isShown={index === frameIndex} />
          </div>
        ))}
      </div>
      <div className="relative flex flex-col items-center gap-1 lg:items-start">
        {children}
        <div
          role="tablist"
          aria-label="Take to your AI, step by step"
          aria-orientation="vertical"
          onKeyDown={onStepKeyDown}
          className="flex w-full flex-col gap-1"
        >
          {aiSteps.map((step, index) => {
            const isShown = index === frameIndex;
            return (
              <button
                key={step.id}
                ref={(button) => {
                  stepButtons.current[index] = button;
                }}
                type="button"
                role="tab"
                id={`ai-step-${step.id}`}
                aria-selected={isShown}
                aria-controls="ai-step-panel"
                tabIndex={isShown ? 0 : -1}
                onClick={() => goTo(index)}
                className={cn(
                  "relative flex items-start gap-3 overflow-hidden rounded-xl border px-3 py-3 text-left transition-colors",
                  isShown
                    ? "bg-fd-card shadow-md"
                    : "border-transparent text-fd-muted-foreground hover:bg-fd-accent hover:text-fd-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-bold",
                    isShown && "border-transparent bg-(--table-blue) text-fd-background",
                  )}
                >
                  {index + 1}
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block font-semibold">{step.label}</span>
                  <span
                    className={cn(
                      "text-sm text-fd-muted-foreground",
                      isShown ? "block" : "hidden lg:block",
                    )}
                  >
                    {step.description}
                  </span>
                </span>
                {isShown && isRunning && (
                  <span
                    aria-hidden="true"
                    className="showcase-progress absolute inset-x-0 bottom-0 h-0.5 bg-(--table-blue)"
                    style={{ animationDuration: `${step.durationMs}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>
        <DemoPlayButton isPlaying={isPlaying} onToggle={togglePlaying} demoName="the AI steps" />
      </div>
    </div>
  );
}
