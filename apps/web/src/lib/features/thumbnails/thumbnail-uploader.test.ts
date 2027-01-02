// The thumbnail uploader's timing on a fake clock (DM-01.6): at once after the first save, then
// at most once every 60 seconds, once more before leaving, and never a thrown failure.
import { describe, expect, test, vi } from "vitest";

import {
  drawingLimitMilliseconds,
  type DrawingSteps,
} from "#lib/features/canvas-ui/image-export/drawing-limit.ts";

import { ThumbnailUploader, type ThumbnailDrawing } from "./thumbnail-uploader.ts";

type FakeTimer = { runAt: number; run: () => void };

/** A clock that moves only when the test moves it, with timers that run when their time comes. */
function fakeClock() {
  let currentTime = 1_000_000;
  const timers = new Set<FakeTimer>();
  return {
    now: () => currentTime,
    setTimer: (run: () => void, delayMilliseconds: number) => {
      const timer = { runAt: currentTime + delayMilliseconds, run };
      timers.add(timer);
      return timer as unknown as ReturnType<typeof setTimeout>;
    },
    clearTimer: (timer: ReturnType<typeof setTimeout>) => {
      timers.delete(timer as unknown as FakeTimer);
    },
    advance: (milliseconds: number) => {
      currentTime += milliseconds;
      for (const timer of [...timers]) {
        if (timer.runAt <= currentTime) {
          timers.delete(timer);
          timer.run();
        }
      }
    },
  };
}

/** Lets the uploader's awaited render and upload finish. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 40; turn += 1) {
    await Promise.resolve();
  }
}

const image = new Blob(["image"], { type: "image/webp" });

function uploaderWith(
  options: {
    render?: (steps: DrawingSteps, savedRevision: number) => Promise<ThumbnailDrawing>;
    upload?: (revision: number, image: Blob) => Promise<void>;
  } = {},
) {
  const clock = fakeClock();
  const uploadedRevisions: number[] = [];
  let renderCount = 0;
  let savedRevision = 1;
  const uploader = new ThumbnailUploader({
    render: async (steps) => {
      renderCount += 1;
      return options.render
        ? options.render(steps, savedRevision)
        : { revision: savedRevision, image };
    },
    upload:
      options.upload ??
      (async (revision) => {
        uploadedRevisions.push(revision);
      }),
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
  return {
    uploader,
    clock,
    uploadedRevisions,
    renderCount: () => renderCount,
    /** The server has the diagram at this revision, which the uploader hears. */
    save: (revision: number) => {
      savedRevision = revision;
      uploader.saved(revision);
    },
  };
}

describe("ThumbnailUploader", () => {
  test("DM-01.6 the first save uploads its thumbnail at once", async () => {
    const { save, uploadedRevisions } = uploaderWith();

    save(2);
    await settle();

    expect(uploadedRevisions).toEqual([2]);
  });

  test("DM-01.6 a second save 10 seconds later waits for the end of the 60 seconds", async () => {
    const { save, clock, uploadedRevisions } = uploaderWith();

    save(2);
    await settle();
    clock.advance(10_000);
    save(3);
    await settle();
    expect(uploadedRevisions).toEqual([2]);

    clock.advance(49_999);
    await settle();
    expect(uploadedRevisions).toEqual([2]);

    clock.advance(1);
    await settle();
    expect(uploadedRevisions).toEqual([2, 3]);
  });

  test("DM-01.6 three saves in 60 seconds give two uploads, the second with the newest revision", async () => {
    const { save, clock, uploadedRevisions, renderCount } = uploaderWith();

    save(2);
    await settle();
    clock.advance(5_000);
    save(3);
    clock.advance(5_000);
    save(4);
    clock.advance(60_000);
    await settle();

    expect(uploadedRevisions).toEqual([2, 4]);
    expect(renderCount()).toBe(2);
  });

  test("DM-01.6 a save after the 60 seconds uploads at once again", async () => {
    const { save, clock, uploadedRevisions } = uploaderWith();

    save(2);
    await settle();
    clock.advance(61_000);
    save(3);
    await settle();

    expect(uploadedRevisions).toEqual([2, 3]);
  });

  test("DM-01.6 flush uploads a waiting revision and drops its timer", async () => {
    const { uploader, save, clock, uploadedRevisions } = uploaderWith();

    save(2);
    await settle();
    clock.advance(1_000);
    save(3);
    expect(uploader.hasPendingWork).toBe(true);

    await uploader.flush();
    await settle();
    expect(uploadedRevisions).toEqual([2, 3]);
    expect(uploader.hasPendingWork).toBe(false);

    clock.advance(60_000);
    await settle();
    expect(uploadedRevisions).toEqual([2, 3]);
  });

  test("DM-01.6 flush uploads nothing when no revision waits", async () => {
    const { uploader, uploadedRevisions, renderCount } = uploaderWith();

    await uploader.flush();
    await settle();

    expect(uploadedRevisions).toEqual([]);
    expect(renderCount()).toBe(0);
  });

  test("DM-01.6 flush waits for a render that runs", async () => {
    let finishRender!: (drawing: ThumbnailDrawing) => void;
    const { uploader, save, uploadedRevisions } = uploaderWith({
      render: () => new Promise((resolve) => (finishRender = resolve)),
    });
    save(2);
    let isFlushed = false;
    const flushing = uploader.flush().then(() => (isFlushed = true));
    await settle();
    expect(isFlushed).toBe(false);

    finishRender({ revision: 2, image });
    await flushing;
    await settle();

    expect(uploadedRevisions).toEqual([2]);
  });

  test("DM-01.6 flush lets a render go on that waits for an idle moment", async () => {
    // A page that is never idle.
    vi.stubGlobal("document", { visibilityState: "visible" });
    vi.stubGlobal("requestIdleCallback", () => 0);
    try {
      const { uploader, save, uploadedRevisions } = uploaderWith({
        render: async ({ pause }, revision) => {
          await pause();
          await pause();
          return { revision, image };
        },
      });
      save(2);
      await settle();
      expect(uploadedRevisions).toEqual([]);

      await uploader.flush();
      await settle();
      expect(uploadedRevisions).toEqual([2]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("DM-01.6 a failing upload or render never throws, and the next save tries again", async () => {
    const failedUpload = uploaderWith({
      upload: async () => {
        throw new Error("upload failed");
      },
    });
    failedUpload.save(2);
    await settle();
    await expect(failedUpload.uploader.flush()).resolves.toBeUndefined();

    let renderCount = 0;
    const failedRender = uploaderWith({
      render: () => {
        renderCount += 1;
        throw new Error("render failed");
      },
    });
    failedRender.save(2);
    await settle();
    await expect(failedRender.uploader.flush()).resolves.toBeUndefined();
    failedRender.clock.advance(60_000);
    failedRender.save(3);
    await settle();

    expect(renderCount).toBe(2);
    expect(failedRender.uploadedRevisions).toEqual([]);
  });

  test("DM-01.6 an empty diagram renders nothing and uploads nothing", async () => {
    const { save, uploadedRevisions } = uploaderWith({ render: async () => null });

    save(2);
    await settle();

    expect(uploadedRevisions).toEqual([]);
  });

  test("stop drops a waiting revision and later saves upload nothing", async () => {
    const { uploader, save, clock, uploadedRevisions } = uploaderWith();

    save(2);
    await settle();
    clock.advance(1_000);
    save(3);
    uploader.stop();
    clock.advance(60_000);
    save(4);
    await uploader.flush();
    await settle();

    expect(uploadedRevisions).toEqual([2]);
  });

  test("PF-04.3 an image goes out with the revision it shows, and that one is not drawn again", async () => {
    const drawings: ((drawing: ThumbnailDrawing) => void)[] = [];
    const { save, clock, uploadedRevisions, renderCount } = uploaderWith({
      render: () => new Promise((resolve) => drawings.push(resolve)),
    });

    save(2);
    await settle();
    // Saved before the diagram was read, so the image has it already.
    save(3);
    drawings.shift()!({ revision: 3, image });
    await settle();
    expect(uploadedRevisions).toEqual([3]);
    clock.advance(60_000);
    await settle();
    expect(renderCount()).toBe(1);

    // Saved while the image of the revision before it is drawn: it is in the next one.
    save(4);
    await settle();
    save(5);
    drawings.shift()!({ revision: 4, image });
    await settle();
    clock.advance(60_000);
    await settle();
    drawings.shift()!({ revision: 5, image });
    await settle();
    expect(uploadedRevisions).toEqual([3, 4, 5]);
  });

  test("PF-04.3 a diagram changed before it was read is drawn at its next save, without a wait", async () => {
    let isChanged = true;
    const { save, clock, uploadedRevisions } = uploaderWith({
      render: async (_steps, revision) => (isChanged ? "unsaved" : { revision, image }),
    });

    save(2);
    await settle();
    expect(uploadedRevisions).toEqual([]);

    isChanged = false;
    clock.advance(1_000);
    save(3);
    await settle();
    expect(uploadedRevisions).toEqual([3]);
  });

  test("PF-04.4 a drawing that never ends is given up after 60 seconds, and the next save draws again", async () => {
    let isStuck = true;
    let stuckSteps: DrawingSteps | null = null;
    let finishLate!: (drawing: ThumbnailDrawing) => void;
    const { uploader, save, clock, uploadedRevisions } = uploaderWith({
      render: (steps, revision) => {
        if (!isStuck) {
          return Promise.resolve({ revision, image });
        }
        stuckSteps = steps;
        return new Promise((resolve) => (finishLate = resolve));
      },
    });

    save(2);
    let hasLeft = false;
    const leaving = uploader.flush().then(() => (hasLeft = true));
    clock.advance(drawingLimitMilliseconds - 1);
    await settle();
    expect(hasLeft).toBe(false);
    clock.advance(1);
    await leaving;
    expect(uploader.hasPendingWork).toBe(false);
    expect(stuckSteps!.signal.aborted).toBe(true);
    await expect(stuckSteps!.pause()).rejects.toThrow();

    finishLate({ revision: 2, image });
    await settle();
    expect(uploadedRevisions).toEqual([]);

    isStuck = false;
    save(3);
    await settle();
    expect(uploadedRevisions).toEqual([3]);
  });
});
