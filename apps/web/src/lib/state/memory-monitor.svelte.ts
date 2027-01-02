// MemoryMonitor (D12, PF-02): while started, reads the core's stats, the JS heap, device memory,
// storage and the frame rate every 2 s. It is on for everybody (PF-02.1), so it costs nothing while
// nobody does anything: after one whole second without input or change it rests, with no timer and no
// frame asked for, and so it does in a tab in the background.
import type { RequestResult } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import {
  browserMemorySources,
  type HeapReading,
  type MemorySources,
  type StorageReading,
} from "./memory-sources.ts";

export type MemorySnapshot = {
  /** `stats.wasm_memory_bytes` when above 0 (the Rust core), else `stats.core_heap_bytes`, else null (D4). */
  coreMemoryBytes: number | null;
  /** True when `coreMemoryBytes` is the Rust core's WASM memory, the only core memory with a known limit (D12). */
  isCoreMemoryWasm: boolean;
  jsHeap: HeapReading | null;
  deviceMemoryGigabytes: number | null;
  storage: StorageReading | null;
  /** Null until a full second was measured. */
  framesPerSecond: number | null;
  tables: number;
  columns: number;
  relationships: number;
  renderedObjects: number;
};

/** How often a monitor that is awake reads everything again. */
export const refreshMilliseconds = 2000;

const oneSecond = 1000;
const contextKey = Symbol("memory-monitor");

const emptySnapshot: MemorySnapshot = {
  coreMemoryBytes: null,
  isCoreMemoryWasm: false,
  jsHeap: null,
  deviceMemoryGigabytes: null,
  storage: null,
  framesPerSecond: null,
  tables: 0,
  columns: 0,
  relationships: 0,
  renderedObjects: 0,
};

/** The core's memory: the Rust core's WASM memory, else the TypeScript core's heap (D4). */
function coreMemoryOf(stats: RequestResult<"stats">): number | null {
  if (stats.wasm_memory_bytes > 0) {
    return stats.wasm_memory_bytes;
  }
  return stats.core_heap_bytes ?? null;
}

export class MemoryMonitor {
  snapshot = $state.raw<MemorySnapshot>(emptySnapshot);
  isStarted = $state(false);

  readonly #readStats: () => Promise<RequestResult<"stats">>;
  readonly #countRenderedObjects: () => number;
  readonly #sources: MemorySources;
  #stopListening: (() => void)[] = [];
  #isAwake = false;
  #isRefreshing = false;
  /** Whether anything moved since the second that is measured began. */
  #hasMoved = false;
  #repeatHandle: number | null = null;
  #frameHandle: number | null = null;
  #frameCount = 0;
  #secondStartTime: number | null = null;

  constructor(
    readStats: () => Promise<RequestResult<"stats">>,
    countRenderedObjects: () => number,
    sources: MemorySources = browserMemorySources,
  ) {
    this.#readStats = readStats;
    this.#countRenderedObjects = countRenderedObjects;
    this.#sources = sources;
  }

  /** Reads once now, then every `refreshMilliseconds` while it is awake, and counts the frames. */
  start(): void {
    if (this.isStarted) {
      return;
    }
    this.isStarted = true;
    // A rate from an earlier start would describe another moment.
    this.snapshot = { ...this.snapshot, framesPerSecond: null };
    this.#stopListening = [
      this.#sources.listenToInput(() => this.noteActivity()),
      this.#sources.listenToVisibility(() => this.#followVisibility()),
    ];
    this.#followVisibility();
  }

  /** Stops the timer, the frame loop and the listening; the last snapshot stays. */
  stop(): void {
    this.#rest();
    for (const stopListening of this.#stopListening.splice(0)) {
      stopListening();
    }
    this.isStarted = false;
  }

  /** Something moves or changed: a resting monitor measures again. Called often, so it does no more. */
  noteActivity(): void {
    this.#hasMoved = true;
    if (!this.isStarted || this.#isAwake || this.#sources.isHidden()) {
      return;
    }
    this.#isAwake = true;
    this.#frameCount = 0;
    this.#secondStartTime = null;
    this.#repeatHandle = this.#sources.setRepeat(() => void this.refresh(), refreshMilliseconds);
    this.#frameHandle = this.#sources.requestFrame(this.#countFrame);
  }

  #rest(): void {
    if (this.#repeatHandle !== null) {
      this.#sources.clearRepeat(this.#repeatHandle);
      this.#repeatHandle = null;
    }
    if (this.#frameHandle !== null) {
      this.#sources.cancelFrame(this.#frameHandle);
      this.#frameHandle = null;
    }
    this.#isAwake = false;
  }

  #followVisibility(): void {
    if (this.#sources.isHidden()) {
      this.#rest();
    } else {
      void this.refresh();
      this.noteActivity();
    }
  }

  /**
   * One read of everything into a new snapshot; a failed stats request keeps the last core numbers. A
   * read that comes while one still waits, as for a core that is busy, is left out.
   */
  async refresh(): Promise<void> {
    if (this.#isRefreshing) {
      return;
    }
    this.#isRefreshing = true;
    try {
      await this.#readEverything();
    } finally {
      this.#isRefreshing = false;
    }
  }

  async #readEverything(): Promise<void> {
    const statsReading = this.#readStats().then(
      (stats) => stats,
      () => null,
    );
    const [stats, storage] = await Promise.all([statsReading, this.#sources.estimateStorage()]);
    // Built from the snapshot as it is now, so a frame rate measured meanwhile is kept.
    const last = this.snapshot;
    this.snapshot = {
      coreMemoryBytes: stats ? coreMemoryOf(stats) : last.coreMemoryBytes,
      isCoreMemoryWasm: stats ? stats.wasm_memory_bytes > 0 : last.isCoreMemoryWasm,
      jsHeap: this.#sources.readJsHeap(),
      deviceMemoryGigabytes: this.#sources.readDeviceMemoryGigabytes(),
      storage,
      framesPerSecond: last.framesPerSecond,
      tables: stats ? stats.tables : last.tables,
      columns: stats ? stats.columns : last.columns,
      relationships: stats ? stats.relationships : last.relationships,
      renderedObjects: this.#countRenderedObjects(),
    };
  }

  /**
   * Counts frames; each time a second has passed by the frame timestamps, sets the rate. After a second
   * in which nothing moved it reads everything a last time and rests.
   */
  readonly #countFrame = (time: number): void => {
    this.#frameHandle = null;
    if (!this.isStarted) {
      return;
    }
    if (this.#secondStartTime === null) {
      this.#secondStartTime = time;
      this.#frameCount = 0;
    } else {
      this.#frameCount += 1;
      const elapsed = time - this.#secondStartTime;
      if (elapsed >= oneSecond) {
        const framesPerSecond = Math.round((this.#frameCount * oneSecond) / elapsed);
        this.snapshot = { ...this.snapshot, framesPerSecond };
        if (!this.#hasMoved) {
          this.#rest();
          void this.refresh();
          return;
        }
        this.#hasMoved = false;
        this.#secondStartTime = time;
        this.#frameCount = 0;
      }
    }
    this.#frameHandle = this.#sources.requestFrame(this.#countFrame);
  };
}

export function provideMemoryMonitor(monitor: MemoryMonitor): MemoryMonitor {
  return setContext(contextKey, monitor);
}

export function useMemoryMonitor(): MemoryMonitor {
  return getContext<MemoryMonitor>(contextKey);
}
