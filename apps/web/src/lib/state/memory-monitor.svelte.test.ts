// MemoryMonitor (D12, PF-02.2): what one refresh reads, which number stands for the core's memory,
// how the frame rate is counted, and that nothing runs before start or after stop.
import type { RequestResult } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { MemoryMonitor, refreshMilliseconds } from "./memory-monitor.svelte.ts";
import type { HeapReading, MemorySources, StorageReading } from "./memory-sources.ts";

type FakeReadings = {
  jsHeap: HeapReading | null;
  deviceMemoryGigabytes: number | null;
  storage: StorageReading | null;
};

/** Browser sources whose frames and repeats run only when the test says so. */
function fakeSources(readings: FakeReadings) {
  const frames = new Map<number, (time: number) => void>();
  const repeats = new Map<number, { run: () => void; milliseconds: number }>();
  const listeners = { input: new Set<() => void>(), visibility: new Set<() => void>() };
  let nextHandle = 1;
  let isHidden = false;
  const listen = (to: Set<() => void>, listener: () => void) => {
    to.add(listener);
    return () => void to.delete(listener);
  };
  const sources: MemorySources = {
    readJsHeap: () => readings.jsHeap,
    readDeviceMemoryGigabytes: () => readings.deviceMemoryGigabytes,
    estimateStorage: async () => readings.storage,
    requestFrame: (step) => {
      const handle = nextHandle++;
      frames.set(handle, step);
      return handle;
    },
    cancelFrame: (handle) => {
      frames.delete(handle);
    },
    setRepeat: (run, milliseconds) => {
      const handle = nextHandle++;
      repeats.set(handle, { run, milliseconds });
      return handle;
    },
    clearRepeat: (handle) => {
      repeats.delete(handle);
    },
    isHidden: () => isHidden,
    listenToVisibility: (onChange) => listen(listeners.visibility, onChange),
    listenToInput: (onInput) => listen(listeners.input, onInput),
  };
  /** Runs the frames waiting now at `time`, as the browser does once per frame. */
  function runFrame(time: number): void {
    const waiting = [...frames.values()];
    frames.clear();
    for (const step of waiting) {
      step(time);
    }
  }
  /** Runs the frames of that many whole seconds from `startTime` on, as long as one is asked for. */
  function runSeconds(startTime: number, seconds: number): void {
    for (let frame = 0; frame <= seconds * 50 && frames.size > 0; frame += 1) {
      runFrame(startTime + frame * 20);
    }
  }
  const moveThePointer = () => listeners.input.forEach((onInput) => onInput());
  const setHidden = (hidden: boolean) => {
    isHidden = hidden;
    listeners.visibility.forEach((onChange) => onChange());
  };
  return { sources, frames, repeats, listeners, runFrame, runSeconds, moveThePointer, setHidden };
}

function statsOf(
  memory: { wasm: number; heap?: number },
  counts = { tables: 3, columns: 12, relationships: 2 },
): RequestResult<"stats"> {
  return {
    wasm_memory_bytes: memory.wasm,
    ...(memory.heap === undefined ? {} : { core_heap_bytes: memory.heap }),
    ...counts,
    revision: 4,
  };
}

const chromiumReadings: FakeReadings = {
  jsHeap: { usedBytes: 40_000_000, limitBytes: 4_000_000_000 },
  deviceMemoryGigabytes: 8,
  storage: { usedBytes: 1_500_000, quotaBytes: 2_000_000_000 },
};

describe("MemoryMonitor", () => {
  test("PF-02.2 a refresh reads the core's counts and memory, the JS heap, device memory and storage", async () => {
    const { sources } = fakeSources(chromiumReadings);
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 0, heap: 25_000_000 }),
      () => 17,
      sources,
    );
    await monitor.refresh();
    expect(monitor.snapshot).toEqual({
      coreMemoryBytes: 25_000_000,
      isCoreMemoryWasm: false,
      jsHeap: { usedBytes: 40_000_000, limitBytes: 4_000_000_000 },
      deviceMemoryGigabytes: 8,
      storage: { usedBytes: 1_500_000, quotaBytes: 2_000_000_000 },
      framesPerSecond: null,
      tables: 3,
      columns: 12,
      relationships: 2,
      renderedObjects: 17,
    });
  });

  test("PF-02.2 core memory is the WASM memory when the core reports it, else the core's JS heap", async () => {
    const cases: { wasm: number; heap?: number; expected: number | null }[] = [
      { wasm: 5, heap: 7, expected: 5 },
      { wasm: 0, heap: 7, expected: 7 },
      { wasm: 0, expected: null },
    ];
    for (const { wasm, heap, expected } of cases) {
      const { sources } = fakeSources(chromiumReadings);
      const monitor = new MemoryMonitor(
        async () => statsOf({ wasm, heap }),
        () => 0,
        sources,
      );
      await monitor.refresh();
      expect(monitor.snapshot.coreMemoryBytes).toBe(expected);
    }
  });

  test("PF-02.2 a number the browser does not expose stays null", async () => {
    const { sources } = fakeSources({ jsHeap: null, deviceMemoryGigabytes: null, storage: null });
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 0 }),
      () => 0,
      sources,
    );
    await monitor.refresh();
    expect(monitor.snapshot.jsHeap).toBeNull();
    expect(monitor.snapshot.deviceMemoryGigabytes).toBeNull();
    expect(monitor.snapshot.storage).toBeNull();
    expect(monitor.snapshot.coreMemoryBytes).toBeNull();
  });

  test("PF-02.2 a failed stats request keeps the last core numbers", async () => {
    const { sources } = fakeSources(chromiumReadings);
    let isFailing = false;
    const monitor = new MemoryMonitor(
      async () => {
        if (isFailing) {
          throw new Error("no document open");
        }
        return statsOf({ wasm: 0, heap: 9 });
      },
      () => 0,
      sources,
    );
    await monitor.refresh();
    isFailing = true;
    await monitor.refresh();
    expect(monitor.snapshot.coreMemoryBytes).toBe(9);
    expect(monitor.snapshot.tables).toBe(3);
  });

  test("PF-02.2 the frame rate counts the frames of each second", () => {
    const { sources, runFrame } = fakeSources(chromiumReadings);
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 0 }),
      () => 0,
      sources,
    );
    monitor.start();
    // The first frame starts the second; 60 more frames 16.7 ms apart end it.
    for (let frame = 0; frame <= 60; frame += 1) {
      runFrame(1000 + frame * 16.7);
      if (frame < 60) {
        expect(monitor.snapshot.framesPerSecond).toBeNull();
      }
    }
    expect(monitor.snapshot.framesPerSecond).toBe(60);
    monitor.stop();
  });

  test("PF-02.2 it reads nothing until started and stops its timer and frame loop when stopped", async () => {
    const { sources, frames, repeats, listeners } = fakeSources(chromiumReadings);
    let statsCalls = 0;
    const monitor = new MemoryMonitor(
      async () => {
        statsCalls += 1;
        return statsOf({ wasm: 0 });
      },
      () => 0,
      sources,
    );
    expect(statsCalls).toBe(0);
    expect(repeats.size).toBe(0);
    expect(frames.size).toBe(0);

    monitor.start();
    monitor.start();
    expect(monitor.isStarted).toBe(true);
    expect(statsCalls).toBe(1);
    expect([...repeats.values()].map((repeat) => repeat.milliseconds)).toEqual([
      refreshMilliseconds,
    ]);
    expect(frames.size).toBe(1);
    // A core that has not answered yet is not asked again.
    [...repeats.values()][0]!.run();
    expect(statsCalls).toBe(1);
    await expect.poll(() => monitor.snapshot.tables).toBe(3);
    [...repeats.values()][0]!.run();
    expect(statsCalls).toBe(2);

    monitor.stop();
    expect(monitor.isStarted).toBe(false);
    expect(repeats.size).toBe(0);
    expect(frames.size).toBe(0);
    expect(listeners.input.size + listeners.visibility.size).toBe(0);
  });

  /** A started monitor that has measured the opening and rests. */
  async function restingMonitor() {
    const browser = fakeSources(chromiumReadings);
    const calls = { stats: 0 };
    const monitor = new MemoryMonitor(
      async () => {
        calls.stats += 1;
        return statsOf({ wasm: 65_536 });
      },
      () => 0,
      browser.sources,
    );
    monitor.start();
    await expect.poll(() => monitor.snapshot.tables).toBe(3);
    browser.runSeconds(1000, 5);
    expect(browser.frames.size + browser.repeats.size).toBe(0);
    await expect.poll(() => calls.stats).toBe(2);
    return { ...browser, monitor, calls };
  }

  test("PF-02.1 after a second in which nothing moves it asks for no frame and runs no timer, and keeps its numbers", async () => {
    const { monitor, frames, repeats, moveThePointer, runSeconds } = await restingMonitor();
    expect(monitor.isStarted).toBe(true);
    expect(monitor.snapshot).toMatchObject({ framesPerSecond: 50, coreMemoryBytes: 65_536 });

    moveThePointer();
    moveThePointer();
    expect([frames.size, repeats.size]).toEqual([1, 1]);
    // It goes on while the pointer moves.
    for (let second = 0; second < 4; second += 1) {
      runSeconds(10_000 + second * 1020, 1);
      moveThePointer();
      expect([frames.size, repeats.size]).toEqual([1, 1]);
    }
    runSeconds(20_000, 3);
    expect([frames.size, repeats.size]).toEqual([0, 0]);

    monitor.noteActivity();
    expect([frames.size, repeats.size]).toEqual([1, 1]);
    monitor.stop();
    monitor.noteActivity();
    expect([frames.size, repeats.size]).toEqual([0, 0]);
  });

  test("PF-02.1 in a tab in the background it measures nothing, and goes on when the tab is back", async () => {
    const { monitor, calls, frames, repeats, moveThePointer, setHidden } = await restingMonitor();
    moveThePointer();
    setHidden(true);
    expect([frames.size, repeats.size]).toEqual([0, 0]);
    monitor.noteActivity();
    expect([frames.size, repeats.size]).toEqual([0, 0]);
    expect(calls.stats).toBe(2);
    setHidden(false);
    expect([frames.size, repeats.size]).toEqual([1, 1]);
    monitor.stop();
  });

  test("PF-02.1 opened in the background, it reads for the first time when the tab is shown", async () => {
    const { sources, frames, repeats, setHidden } = fakeSources(chromiumReadings);
    setHidden(true);
    const monitor = new MemoryMonitor(
      async () => statsOf({ wasm: 65_536 }),
      () => 0,
      sources,
    );
    monitor.start();
    expect([frames.size, repeats.size]).toEqual([0, 0]);
    setHidden(false);
    await expect.poll(() => monitor.snapshot.coreMemoryBytes).toBe(65_536);
    monitor.stop();
  });
});
