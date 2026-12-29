"use client";

import { PauseIcon, PlayIcon } from "lucide-react";
import { type RefObject, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { cn } from "@/lib/utils";

/** How long a demo's finished picture stands before it first plays. */
const finishedPictureMs = 900;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(onChange: () => void) {
  const mediaQuery = window.matchMedia(reducedMotionQuery);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

/** Whether the visitor asks for less motion; true on the server, so nothing plays by itself. */
function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeToReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
}

type DemoPlayback<Frame> = {
  /** The element whose visibility starts and stops the demo. */
  container: RefObject<HTMLDivElement | null>;
  frame: Frame;
  frameIndex: number;
  /** Whether it is set to play, in view or not; the button shows this. */
  isPlaying: boolean;
  /** Whether it is moving on right now: set to play, and in view. */
  isRunning: boolean;
  togglePlaying: () => void;
  /** Shows a frame the visitor picked, and stops there. */
  goTo: (frameIndex: number) => void;
};

type DemoPlaybackOptions = {
  /** The frame shown before it plays and without JavaScript; the last one, a finished picture. */
  startIndex?: number;
  /** How long that frame shows the first time. */
  firstWaitMs?: number;
};

/**
 * Plays a list of frames in a loop, each for its own time. It plays only while the container is in
 * view, and with reduced motion on only once the visitor presses Play.
 */
export function useDemoPlayback<Frame extends { durationMs: number }>(
  frames: readonly Frame[],
  { startIndex = frames.length - 1, firstWaitMs = finishedPictureMs }: DemoPlaybackOptions = {},
): DemoPlayback<Frame> {
  const container = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = usePrefersReducedMotion();
  const [isInView, setIsInView] = useState(false);
  /** What the visitor chose with the button; null leaves it to their motion setting. */
  const [chosenPlaying, setChosenPlaying] = useState<boolean | null>(null);
  /** Null before the demo has played. */
  const [playedIndex, setPlayedIndex] = useState<number | null>(null);

  const isPlaying = chosenPlaying ?? !prefersReducedMotion;
  const isRunning = isPlaying && isInView;
  const frameIndex = playedIndex ?? startIndex;

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => setIsInView(entries.at(-1)?.isIntersecting ?? false),
      { threshold: 0.4 },
    );
    if (container.current) {
      observer.observe(container.current);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isRunning) {
      return;
    }
    const waitMs = playedIndex === null ? firstWaitMs : frames[frameIndex]!.durationMs;
    const timer = setTimeout(() => {
      setPlayedIndex((frameIndex + 1) % frames.length);
    }, waitMs);
    return () => clearTimeout(timer);
  }, [frames, isRunning, playedIndex, frameIndex, firstWaitMs]);

  return {
    container,
    frame: frames[frameIndex]!,
    frameIndex,
    isPlaying,
    isRunning,
    togglePlaying: () => setChosenPlaying(!isPlaying),
    goTo: (pickedIndex) => {
      setPlayedIndex(pickedIndex);
      setChosenPlaying(false);
    },
  };
}

type DemoPlayButtonProps = {
  isPlaying: boolean;
  onToggle: () => void;
  /** What it plays, read after "Pause" or "Play", such as `the demo`. */
  demoName: string;
  className?: string;
};

/** Plain text, placed outside the demo's frame, so it does not look like a part of the app. */
export function DemoPlayButton({ isPlaying, onToggle, demoName, className }: DemoPlayButtonProps) {
  const Icon = isPlaying ? PauseIcon : PlayIcon;
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm px-1.5 py-1 font-mono max-sm:min-h-11 max-sm:px-5 text-xs text-fd-muted-foreground underline-offset-4 transition-colors hover:text-fd-foreground hover:underline",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3" />
      {isPlaying ? "Pause" : "Play"}
      <span className="sr-only"> {demoName}</span>
    </button>
  );
}
