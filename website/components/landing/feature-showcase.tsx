"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { type KeyboardEvent, useRef } from "react";

import { basePath } from "@/lib/base-path";
import { type ShowcaseSlide, slideOffset } from "@/lib/landing/showcase-slides";
import { cn } from "@/lib/utils";

import { DemoPlayButton, useDemoPlayback } from "./demo-playback";

/** How far a finger moves sideways before it counts as a swipe, in pixels. */
const swipeDistance = 40;

type FeatureShowcaseProps = {
  /** Starts the ids of its tabs and panel, so a page can have more than one. */
  showcaseId: string;
  slides: readonly ShowcaseSlide[];
  /** What the tabs are together, for screen readers. */
  tabListName: string;
  /** What Pause and Play are about, such as `the slides`. */
  demoName: string;
  /** The columns of the tab list, by the number of slides. */
  tabListClassName: string;
};

/** Where a slide stands: the shown one in front, its neighbours turned away on both sides. */
function slideTransform(offset: number): string {
  if (offset === 0) {
    return "translateX(-50%)";
  }
  const side = Math.sign(offset);
  const isNeighbour = Math.abs(offset) === 1;
  const shift = isNeighbour ? 62 : 95;
  const depth = isNeighbour ? 260 : 520;
  return `translateX(calc(-50% + ${side * shift}%)) translateZ(-${depth}px) rotateY(${side * -34}deg)`;
}

/** A slide's screenshot in the theme in use; the browser loads only that one. */
function SlideImage({ slide, isShown }: { slide: ShowcaseSlide; isShown: boolean }) {
  return (["light", "dark"] as const).map((theme) => (
    // A plain image: the site is a static export with no image service.
    <img
      key={theme}
      src={`${basePath}/landing/${slide.id}-${theme}.webp`}
      width={2160}
      height={1290}
      loading="lazy"
      decoding="async"
      draggable={false}
      alt={isShown ? slide.imageDescription : ""}
      className={cn(
        "size-full object-cover",
        theme === "light" ? "block dark:hidden" : "hidden dark:block",
      )}
      style={{ objectPosition: slide.focus }}
    />
  ));
}

/**
 * Features as a stage of real screenshots: one in front, its neighbours turned away
 * beside it, and a glow in the slide's color behind. It moves on by itself while in view, until the
 * visitor picks a slide or presses Pause; with reduced motion on it only changes when asked to.
 */
export function FeatureShowcase({
  showcaseId,
  slides,
  tabListName,
  demoName,
  tabListClassName,
}: FeatureShowcaseProps) {
  const slideCount = slides.length;
  const wrappedIndex = (index: number) => (index + slideCount) % slideCount;
  const { container, frame, frameIndex, isPlaying, isRunning, togglePlaying, goTo } =
    useDemoPlayback(slides, { startIndex: 0, firstWaitMs: slides[0]!.durationMs });
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const touchStartX = useRef<number | null>(null);

  const showSlide = (index: number) => goTo(wrappedIndex(index));

  const onTabKeyDown = (event: KeyboardEvent) => {
    const nextIndexes: Record<string, number> = {
      ArrowLeft: wrappedIndex(frameIndex - 1),
      ArrowRight: wrappedIndex(frameIndex + 1),
      Home: 0,
      End: slideCount - 1,
    };
    const nextIndex = nextIndexes[event.key];
    if (nextIndex === undefined) {
      return;
    }
    event.preventDefault();
    goTo(nextIndex);
    tabButtons.current[nextIndex]?.focus();
  };

  const arrowClassName =
    "absolute top-1/2 z-20 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border bg-fd-card/90 text-fd-foreground shadow-lg transition-colors hover:bg-fd-accent sm:flex";

  return (
    <div
      ref={container}
      data-showcase={isPlaying ? "playing" : "paused"}
      className="relative mt-10"
    >
      {slides.map((slide, index) => (
        <div
          key={slide.id}
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-x-0 -top-24 -bottom-10 motion-safe:transition-opacity motion-safe:duration-1000",
            index === frameIndex ? "opacity-30 dark:opacity-25" : "opacity-0",
          )}
          style={{
            background: `radial-gradient(55% 60% at 50% 50%, var(--table-${slide.glowColor}), transparent)`,
          }}
        />
      ))}

      <div
        id={`${showcaseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${showcaseId}-tab-${frame.id}`}
        className="relative"
      >
        <div
          className="relative mx-auto aspect-[6/5] max-w-[1400px] touch-pan-y [perspective:1800px] sm:aspect-auto sm:h-[min(56vw,640px,60svh)]"
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const endX = event.changedTouches[0]?.clientX;
            if (touchStartX.current === null || endX === undefined) {
              return;
            }
            const distance = endX - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(distance) >= swipeDistance) {
              showSlide(frameIndex + (distance < 0 ? 1 : -1));
            }
          }}
        >
          {slides.map((slide, index) => {
            const offset = slideOffset(index, frameIndex, slideCount);
            const isShown = offset === 0;
            const isNeighbour = Math.abs(offset) === 1;
            return (
              <div
                key={slide.id}
                data-showcase-slide={slide.id}
                aria-hidden={!isShown}
                onClick={isNeighbour ? () => showSlide(index) : undefined}
                className={cn(
                  "absolute top-0 left-1/2 h-full w-[calc(100%-2rem)] overflow-hidden rounded-xl border bg-fd-background shadow-2xl sm:aspect-[2160/1290] sm:w-auto",
                  "motion-safe:transition-[transform,opacity] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
                  isShown && "z-10 ring-1 ring-fd-foreground/10",
                  isNeighbour && "cursor-pointer opacity-45 hover:opacity-70",
                  !isShown && !isNeighbour && "pointer-events-none opacity-0",
                )}
                style={{ transform: slideTransform(offset) }}
              >
                {(isShown || isNeighbour) && <SlideImage slide={slide} isShown={isShown} />}
              </div>
            );
          })}
          <button
            type="button"
            aria-label="Previous screenshot"
            onClick={() => showSlide(frameIndex - 1)}
            className={cn(arrowClassName, "left-4")}
          >
            <ChevronLeftIcon aria-hidden="true" className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next screenshot"
            onClick={() => showSlide(frameIndex + 1)}
            className={cn(arrowClassName, "right-4")}
          >
            <ChevronRightIcon aria-hidden="true" className="size-5" />
          </button>
        </div>

        <div
          key={frame.id}
          className="showcase-caption mx-auto mt-8 flex min-h-28 max-w-2xl flex-col items-center gap-2 px-4 text-center sm:min-h-24"
        >
          <h3 className="text-xl font-bold tracking-tight sm:text-2xl">{frame.title}</h3>
          <p className="text-balance text-fd-muted-foreground">{frame.description}</p>
        </div>
      </div>

      <div className="relative mx-auto mt-4 flex max-w-3xl flex-col items-center gap-3 px-4">
        <div
          role="tablist"
          aria-label={tabListName}
          onKeyDown={onTabKeyDown}
          className={cn("grid w-full gap-x-3 gap-y-1", tabListClassName)}
        >
          {slides.map((slide, index) => {
            const isShown = index === frameIndex;
            return (
              <button
                key={slide.id}
                ref={(button) => {
                  tabButtons.current[index] = button;
                }}
                type="button"
                role="tab"
                id={`${showcaseId}-tab-${slide.id}`}
                aria-selected={isShown}
                aria-controls={`${showcaseId}-panel`}
                tabIndex={isShown ? 0 : -1}
                onClick={() => goTo(index)}
                className={cn(
                  "flex flex-col gap-2 py-2 font-mono text-xs transition-colors",
                  isShown
                    ? "font-semibold text-fd-foreground"
                    : "text-fd-muted-foreground hover:text-fd-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className="block h-0.5 w-full overflow-hidden rounded-full bg-fd-border"
                >
                  {isShown && (
                    <span
                      key={String(isRunning)}
                      className={cn("block h-full bg-blueprint", isRunning && "showcase-progress")}
                      style={{ animationDuration: `${slide.durationMs}ms` }}
                    />
                  )}
                </span>
                {slide.label}
              </button>
            );
          })}
        </div>
        <DemoPlayButton isPlaying={isPlaying} onToggle={togglePlaying} demoName={demoName} />
      </div>
    </div>
  );
}
