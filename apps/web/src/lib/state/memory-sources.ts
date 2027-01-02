// What the memory panel reads from the browser (D12). Every read returns null where the browser
// does not expose the number, so the panel shows "not available in this browser". The monitor
// reads the browser only through these functions, so tests replace them.

export type HeapReading = { usedBytes: number; limitBytes: number };
export type StorageReading = { usedBytes: number; quotaBytes: number };

export type MemorySources = {
  /** `performance.memory`, Chromium only. */
  readJsHeap(): HeapReading | null;
  /** `navigator.deviceMemory` (rounded and capped by the browser), Chromium only. */
  readDeviceMemoryGigabytes(): number | null;
  /** `navigator.storage.estimate()`; never rejects. */
  estimateStorage(): Promise<StorageReading | null>;
  /** `requestAnimationFrame`. */
  requestFrame(step: (time: number) => void): number;
  /** `cancelAnimationFrame`. */
  cancelFrame(handle: number): void;
  /** `setInterval`. */
  setRepeat(run: () => void, milliseconds: number): number;
  /** `clearInterval`. */
  clearRepeat(handle: number): void;
  /** Whether the tab is in the background. */
  isHidden(): boolean;
  /** Calls back when the tab goes to the background or comes back; returns what stops it. */
  listenToVisibility(onChange: () => void): () => void;
  /** Calls back when the person moves the pointer, scrolls or presses a key; returns what stops it. */
  listenToInput(onInput: () => void): () => void;
};

/** `performance.memory` and `navigator.deviceMemory` are not in the standard types. */
type PerformanceWithMemory = Performance & {
  memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number };
};
type NavigatorWithDeviceMemory = Navigator & { deviceMemory?: number };

function readJsHeap(): HeapReading | null {
  if (typeof performance === "undefined") {
    return null;
  }
  const memory = (performance as PerformanceWithMemory).memory;
  if (!memory || typeof memory.usedJSHeapSize !== "number") {
    return null;
  }
  return { usedBytes: memory.usedJSHeapSize, limitBytes: memory.jsHeapSizeLimit };
}

function readDeviceMemoryGigabytes(): number | null {
  if (typeof navigator === "undefined") {
    return null;
  }
  const deviceMemory = (navigator as NavigatorWithDeviceMemory).deviceMemory;
  return typeof deviceMemory === "number" ? deviceMemory : null;
}

async function estimateStorage(): Promise<StorageReading | null> {
  if (typeof navigator === "undefined" || typeof navigator.storage?.estimate !== "function") {
    return null;
  }
  try {
    const estimate = await navigator.storage.estimate();
    if (typeof estimate.usage !== "number" || typeof estimate.quota !== "number") {
      return null;
    }
    return { usedBytes: estimate.usage, quotaBytes: estimate.quota };
  } catch {
    return null;
  }
}

function listenToVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

const inputEvents = ["pointerdown", "pointermove", "wheel", "keydown"] as const;

function listenToInput(onInput: () => void): () => void {
  // While capturing, since the canvas and the dialogs keep some of them for themselves.
  const options = { capture: true, passive: true };
  for (const name of inputEvents) {
    window.addEventListener(name, onInput, options);
  }
  return () => {
    for (const name of inputEvents) {
      window.removeEventListener(name, onInput, options);
    }
  };
}

export const browserMemorySources: MemorySources = {
  readJsHeap,
  readDeviceMemoryGigabytes,
  estimateStorage,
  requestFrame: (step) => requestAnimationFrame(step),
  cancelFrame: (handle) => cancelAnimationFrame(handle),
  setRepeat: (run, milliseconds) => window.setInterval(run, milliseconds),
  clearRepeat: (handle) => window.clearInterval(handle),
  isHidden: () => document.hidden,
  listenToVisibility,
  listenToInput,
};
