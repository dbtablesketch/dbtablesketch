// The thumbnail after a server save (DM-01.6): rendered and uploaded at most once every 60
// seconds while editing goes on, and once more for the last save before the editor is left. The
// save request has always answered before `saved` is called, and nothing here ever throws or
// touches the save status: a render or upload that fails, or takes too long (PF-04.4), is dropped, and
// the next save tries again.
import {
  drawWithinLimit,
  type DrawingSteps,
} from "#lib/features/canvas-ui/image-export/drawing-limit.ts";
import { DrawingPace } from "#lib/features/canvas-ui/image-export/drawing-pace.ts";

type TimerHandle = ReturnType<typeof setTimeout>;

/**
 * An image with the revision it shows (PF-04.3), null when there is nothing to upload, and "unsaved"
 * when the diagram had changes that are not saved, so no revision is what an image would show.
 */
export type ThumbnailDrawing = { revision: number; image: Blob } | "unsaved" | null;

export type ThumbnailUploaderOptions = {
  /** The saved diagram as an image. */
  render: (steps: DrawingSteps) => Promise<ThumbnailDrawing>;
  /** Stores the image as the thumbnail of a saved revision (SV-06.13). */
  upload: (revision: number, image: Blob) => Promise<void>;
  /** The current time in milliseconds; replaced in tests. */
  now?: () => number;
  setTimer?: (run: () => void, delayMilliseconds: number) => TimerHandle;
  clearTimer?: (timer: TimerHandle) => void;
};

/** The shortest time between two thumbnail uploads while editing goes on. */
export const thumbnailIntervalMilliseconds = 60_000;

export class ThumbnailUploader {
  readonly #render: ThumbnailUploaderOptions["render"];
  readonly #upload: (revision: number, image: Blob) => Promise<void>;
  readonly #now: () => number;
  readonly #setTimer: (run: () => void, delayMilliseconds: number) => TimerHandle;
  readonly #clearTimer: (timer: TimerHandle) => void;
  /** When the last render and upload started, or null before the first. */
  #lastUploadStartedAt: number | null = null;
  /** The newest revision whose thumbnail was sent, unless that failed. */
  #sentRevision = 0;
  /** The newest saved revision whose thumbnail waits for the end of the 60 seconds. */
  #waitingRevision: number | null = null;
  #timer: TimerHandle | null = null;
  /** The render that runs, so leaving can wait for it while the session is still open. */
  #rendering: { drawing: Promise<ThumbnailDrawing>; pace: DrawingPace } | null = null;
  #isStopped = false;

  constructor(options: ThumbnailUploaderOptions) {
    this.#render = options.render;
    this.#upload = options.upload;
    this.#now = options.now ?? (() => Date.now());
    this.#setTimer =
      options.setTimer ?? ((run, delayMilliseconds) => setTimeout(run, delayMilliseconds));
    this.#clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer));
  }

  /** Whether a thumbnail waits or renders, so leaving the editor should `flush` first. */
  get hasPendingWork(): boolean {
    return this.#waitingRevision !== null || this.#rendering !== null;
  }

  /**
   * Called after each successful server save with the revision the server answered. Uploads at
   * once when nothing was uploaded in the last 60 seconds; otherwise the newest revision waits
   * for the end of them.
   */
  saved(revision: number): void {
    if (this.#isStopped || revision <= this.#sentRevision) {
      return;
    }
    const lastUploadStartedAt = this.#lastUploadStartedAt;
    const elapsed = lastUploadStartedAt === null ? null : this.#now() - lastUploadStartedAt;
    if (this.#timer === null && (elapsed === null || elapsed >= thumbnailIntervalMilliseconds)) {
      void this.#renderAndUpload();
      return;
    }
    this.#waitingRevision = Math.max(this.#waitingRevision ?? revision, revision);
    if (this.#timer === null) {
      this.#timer = this.#setTimer(
        () => this.#uploadWaitingRevision(),
        thumbnailIntervalMilliseconds - (elapsed ?? 0),
      );
    }
  }

  /**
   * Before leaving the editor: renders a waiting revision now, and resolves once every render has
   * finished, so the session can close. Somebody waits now, so the drawing goes on without waiting
   * for idle moments, and it is given up like any other that takes too long. The upload itself runs on
   * without being waited for.
   */
  async flush(): Promise<void> {
    this.#stopTimer();
    this.#uploadWaitingRevision();
    this.#rendering?.pace.hurry();
    await this.#rendering?.drawing;
  }

  /** The editor closes: a waiting thumbnail is dropped and later saves upload nothing. */
  stop(): void {
    this.#isStopped = true;
    this.#stopTimer();
    this.#waitingRevision = null;
  }

  #uploadWaitingRevision(): void {
    this.#timer = null;
    const revision = this.#waitingRevision;
    this.#waitingRevision = null;
    // The image sent last may have been read when this revision was saved already.
    if (revision !== null && revision > this.#sentRevision && !this.#isStopped) {
      void this.#renderAndUpload();
    }
  }

  async #renderAndUpload(): Promise<void> {
    const uploadStartedBefore = this.#lastUploadStartedAt;
    this.#lastUploadStartedAt = this.#now();
    // Called inside an async function, so a render that throws at once is caught as well.
    const pace = new DrawingPace();
    const drawing = drawWithinLimit(async (steps) => this.#render(steps), pace.pause, {
      setTimer: this.#setTimer,
      clearTimer: this.#clearTimer,
    }).catch(() => null);
    const rendering = { drawing, pace };
    this.#rendering = rendering;
    const drawn = await drawing;
    if (this.#rendering === rendering) {
      this.#rendering = null;
    }
    if (drawn === "unsaved") {
      // Nothing was drawn, so the save of what changed need not wait.
      this.#lastUploadStartedAt = uploadStartedBefore;
      if (this.#waitingRevision !== null) {
        this.#stopTimer();
        this.#uploadWaitingRevision();
      }
      return;
    }
    if (drawn === null || drawn.revision <= this.#sentRevision) {
      return;
    }
    const sentBefore = this.#sentRevision;
    this.#sentRevision = drawn.revision;
    try {
      await this.#upload(drawn.revision, drawn.image);
    } catch {
      if (this.#sentRevision === drawn.revision) {
        this.#sentRevision = sentBefore;
      }
      // Dropped: the next save uploads a newer thumbnail (DM-01.6).
    }
  }

  #stopTimer(): void {
    if (this.#timer !== null) {
      this.#clearTimer(this.#timer);
      this.#timer = null;
    }
  }
}
