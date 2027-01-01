"use client";

import { ChevronLeftIcon, ChevronRightIcon, MaximizeIcon } from "lucide-react";
import {
  Fragment,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";

import { basePath } from "@/lib/base-path";
import {
  glowColors,
  nextGlowColor,
  type ShowcaseSlide,
  slideOffset,
} from "@/lib/landing/showcase-slides";
import { cn } from "@/lib/utils";

import { DemoPlayButton, useDemoPlayback } from "./demo-playback";
import { type AppEdition, EditionBadge } from "./edition-badge";

/** How far a finger moves sideways before the slide follows it, in pixels; less is a tap. */
const dragStartDistance = 8;

/** How far a slide is dragged before letting go shows the next one, in pixels. */
const swipeDistance = 40;

/** Fades one direction of the glow out at both ends, softly, so no edge shows. */
const glowFadeStops =
  "transparent, rgb(0 0 0 / 0.15) 4%, rgb(0 0 0 / 0.5) 8%, rgb(0 0 0 / 0.85) 12%, black 16%, black 84%, rgb(0 0 0 / 0.85) 88%, rgb(0 0 0 / 0.5) 92%, rgb(0 0 0 / 0.15) 96%, transparent";

/** A rectangular glow: it fades at the sides and at the top and bottom, not in a circle. */
const glowFade: CSSProperties = {
  maskImage: `linear-gradient(to right, ${glowFadeStops}), linear-gradient(to bottom, ${glowFadeStops})`,
  maskComposite: "intersect",
};

type FeatureShowcaseProps = {
  /** Starts the ids of its tabs and panel, so a page can have more than one. */
  showcaseId: string;
  slides: readonly ShowcaseSlide[];
  /** Which app the slideshow is about; a badge on every slide says who has the feature. */
  edition: AppEdition;
  /** What the tabs are together, for screen readers. */
  tabListName: string;
  /** What Pause and Play are about, such as `the slides`. */
  demoName: string;
  /** The width of the tab list and its tabs, by the number of slides. */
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

/** On phones, a way to the whole screenshot, to zoom into; one link for each theme. */
function FullSizeLinks({ slide }: { slide: ShowcaseSlide }) {
  return (["light", "dark"] as const).map((theme) => (
    <a
      key={theme}
      href={`${basePath}/landing/${slide.id}-${theme}.webp`}
      target="_blank"
      draggable={false}
      aria-label={`Open the whole screenshot: ${slide.title}`}
      className={cn(
        "absolute right-2 bottom-2 size-11 items-center justify-center rounded-full border bg-fd-card/95 text-fd-foreground shadow-lg sm:hidden",
        theme === "light" ? "flex dark:hidden" : "hidden max-sm:dark:flex",
      )}
    >
      <MaximizeIcon aria-hidden="true" className="size-4" />
    </a>
  ));
}

/**
 * Features as a stage of real screenshots: one in front, its neighbours turned away
 * beside it, and a soft glow in a random color behind. It moves on by itself while in view, until the
 * visitor picks a slide or presses Pause; with reduced motion on it only changes when asked to.
 */
export function FeatureShowcase({
  showcaseId,
  slides,
  edition,
  tabListName,
  demoName,
  tabListClassName,
}: FeatureShowcaseProps) {
  const slideCount = slides.length;
  const wrappedIndex = (index: number) => (index + slideCount) % slideCount;
  const { container, frame, frameIndex, isPlaying, isRunning, togglePlaying, goTo } =
    useDemoPlayback(slides, { startIndex: 0, firstWaitMs: slides[0]!.durationMs });
  const tabButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const stage = useRef<HTMLDivElement>(null);
  const glows = useRef<(HTMLDivElement | null)[]>([]);
  const lastGlowColor = useRef<string | null>(null);

  // Each slide that comes up glows in a random color. It is set on the element, not while
  // rendering, so the page built ahead of time and the one in the browser stay the same.
  useEffect(() => {
    const color = nextGlowColor(lastGlowColor.current, Math.random());
    lastGlowColor.current = color;
    glows.current[frameIndex]?.style.setProperty("background-color", color);
  }, [frameIndex]);

  /** Where the finger or mouse button went down, or null while nothing is held. */
  const dragStart = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  /** Whether the last press moved the slide, so its end is no click on what is below it. */
  const hasDragged = useRef(false);
  /** How far the slides are dragged now, in pixels; null while they are not. */
  const [dragDistance, setDragDistance] = useState<number | null>(null);

  const showSlide = (index: number) => goTo(wrappedIndex(index));

  const onPointerDown = (event: PointerEvent) => {
    hasDragged.current = false;
    // A mouse drags the picture only, so the text below it can still be selected.
    const isOnStage = stage.current?.contains(event.target as Node) ?? false;
    if (!event.isPrimary || event.button !== 0 || (event.pointerType === "mouse" && !isOnStage)) {
      return;
    }
    dragStart.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  };

  const onPointerMove = (event: PointerEvent) => {
    const start = dragStart.current;
    if (start === null || event.pointerId !== start.pointerId) {
      return;
    }
    const distance = event.clientX - start.x;
    if (dragDistance === null) {
      const isSideways = Math.abs(distance) > Math.abs(event.clientY - start.y);
      if (Math.abs(distance) < dragStartDistance || !isSideways) {
        return;
      }
      hasDragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      // Stops the slides from moving on under the finger.
      goTo(frameIndex);
    }
    setDragDistance(distance);
  };

  const onPointerUp = () => {
    dragStart.current = null;
    if (dragDistance !== null && Math.abs(dragDistance) >= swipeDistance) {
      showSlide(frameIndex + (dragDistance < 0 ? 1 : -1));
    }
    setDragDistance(null);
  };

  /** The browser took the finger over, to scroll the page or to zoom. */
  const onPointerCancel = () => {
    dragStart.current = null;
    setDragDistance(null);
  };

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
      className="relative mt-8 sm:mt-10"
    >
      <div
        id={`${showcaseId}-panel`}
        role="tabpanel"
        aria-labelledby={`${showcaseId}-tab-${frame.id}`}
        className="relative [touch-action:pan-y_pinch-zoom]"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClickCapture={(event) => {
          if (hasDragged.current) {
            hasDragged.current = false;
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <div
          ref={stage}
          data-showcase-stage
          className="relative mx-auto aspect-square max-w-[1400px] select-none [perspective:1800px] sm:aspect-auto sm:h-[min(56vw,640px,52svh)]"
        >
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              ref={(glow) => {
                glows.current[index] = glow;
              }}
              data-showcase-glow
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute inset-x-0 -inset-y-14 sm:-inset-y-20 motion-safe:transition-opacity motion-safe:duration-1000",
                index === frameIndex ? "opacity-10" : "opacity-0",
              )}
              style={{ backgroundColor: glowColors[0], ...glowFade }}
            />
          ))}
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
                  dragDistance === null &&
                    "motion-safe:transition-[transform,opacity] motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.22,1,0.36,1)]",
                  isShown && "z-10 ring-1 ring-fd-foreground/10",
                  isNeighbour && "cursor-pointer opacity-45 hover:opacity-70",
                  !isShown && !isNeighbour && "pointer-events-none opacity-0",
                )}
                style={{
                  transform: `translateX(${dragDistance ?? 0}px) ${slideTransform(offset)}`,
                }}
              >
                {(isShown || isNeighbour) && <SlideImage slide={slide} isShown={isShown} />}
                {isShown && <FullSizeLinks slide={slide} />}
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

        <div className="mx-auto mt-5 flex max-w-2xl flex-col items-center gap-4 px-4 text-center sm:mt-8">
          <EditionBadge
            edition={frame.isServerOnly ? "server" : edition === "server" ? "both" : "browser"}
          />
          {/* Every caption in one place, so the tallest keeps the height and nothing below moves. */}
          <div className="grid w-full">
            {slides.map((slide, index) => (
              <div
                key={slide.id}
                data-showcase-caption={slide.id}
                className={cn(
                  "col-start-1 row-start-1 flex flex-col items-center gap-2 motion-safe:transition-opacity motion-safe:duration-500",
                  index === frameIndex ? "opacity-100" : "invisible opacity-0",
                )}
              >
                <h3 className="text-xl font-bold tracking-tight sm:text-2xl">{slide.title}</h3>
                <p className="text-balance text-fd-muted-foreground">{slide.description}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative mx-auto mt-3 sm:mt-4 flex max-w-6xl flex-col items-center gap-1 sm:gap-3 px-4">
        <div
          role="tablist"
          aria-label={tabListName}
          onKeyDown={onTabKeyDown}

          className={cn(
            "flex w-full flex-wrap justify-center gap-x-3 gap-y-1 max-sm:gap-1.5",
            tabListClassName,
          )}
        >
          {slides.map((slide, index) => {
            const isShown = index === frameIndex;
            const isLastServerSlide =
              slide.isServerOnly === true && slides[index + 1]?.isServerOnly !== true;
            return (
              <Fragment key={slide.id}>
                <button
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
                    "flex flex-col gap-2 py-2 text-sm font-medium transition-colors sm:max-md:text-xs max-sm:min-h-11 max-sm:justify-center max-sm:rounded-full max-sm:border max-sm:px-3",
                    isShown
                      ? "font-semibold text-fd-foreground max-sm:border-blueprint/40 max-sm:bg-blueprint-soft"
                      : "text-fd-muted-foreground hover:text-fd-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="block h-0.5 w-full overflow-hidden rounded-full bg-fd-border max-sm:hidden"
                  >
                    {isShown && (
                      <span
                        key={String(isRunning)}
                        className={cn(
                          "block h-full",
                          slide.isServerOnly ? "bg-self-hosted" : "bg-blueprint",
                          isRunning && "showcase-progress",
                        )}
                        style={{ animationDuration: `${slide.durationMs}ms` }}
                      />
                    )}
                  </span>
                  <span className="whitespace-nowrap">
                    {slide.isServerOnly && (
                      <span aria-hidden="true" className="text-self-hosted">
                        +{" "}
                      </span>
                    )}
                    {slide.label}
                  </span>
                </button>
                {/* Starts a new row, so the server's own tabs stand together. */}
                {isLastServerSlide && index < slideCount - 1 && (
                  <span aria-hidden="true" className="max-sm:hidden" style={{ width: "100%" }} />
                )}
              </Fragment>
            );
          })}
        </div>
        {/* On phones and tablets a swipe or a tap on a tab stops the slides, so no button is needed. */}
        <DemoPlayButton
          isPlaying={isPlaying}
          onToggle={togglePlaying}
          demoName={demoName}
          className="max-lg:hidden"
        />
      </div>
    </div>
  );
}
