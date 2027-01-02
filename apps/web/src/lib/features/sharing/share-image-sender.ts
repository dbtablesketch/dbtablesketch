// When the image of a public diagram is sent (SH-04.2): after a save, after going public and after
// New link, once the page is idle. One image is made at a time, and one that is no longer the
// newest is not finished: the next one is begun when nothing changed for a moment, so nobody who goes
// on typing has images drawn that are never sent (PF-04.1). Nothing here ever throws or touches the
// save status: an image that fails or takes too long is dropped, and the next save sends another
// (SH-04.5, PF-04.4).
import {
  drawWithinLimit,
  type DrawingSteps,
} from "#lib/features/canvas-ui/image-export/drawing-limit.ts";

export type ShareImageSenderOptions = {
  /** Whether the diagram is public as far as this tab knows; a private one sends nothing. */
  isPublic: () => boolean;
  /** The saved diagram as an image with its revision; null when it turns out to be private. */
  draw: (steps: DrawingSteps) => Promise<{ revision: number; image: Blob } | null>;
  upload: (revision: number, image: Blob) => Promise<void>;
  /** Never fails. */
  waitForIdle: () => Promise<void>;
  /** Waits the time in which nothing may change before another try; replaced in tests. */
  waitForQuiet?: () => Promise<void>;
};

/** How long nothing may change after an image that was overtaken by a save. */
const quietMilliseconds = 2000;

const waitQuietTime = () => new Promise<void>((resolve) => setTimeout(resolve, quietMilliseconds));

export class ShareImageSender {
  readonly #options: ShareImageSenderOptions;
  /** Whether something changed since the last image was begun. */
  #isWanted = false;
  #isRunning = false;

  constructor(options: ShareImageSenderOptions) {
    this.#options = options;
  }

  /** The image on the server is missing or old: makes and sends one soon. */
  request(): void {
    this.#isWanted = true;
    if (!this.#isRunning) {
      void this.#run();
    }
  }

  async #run(): Promise<void> {
    this.#isRunning = true;
    while (this.#isWanted) {
      await this.#options.waitForIdle();
      this.#isWanted = false;
      try {
        await this.#sendOne();
      } catch {
        // Dropped: the next save sends a newer one (SH-04.5).
      }
      if (this.#isWanted) {
        await this.#untilQuiet();
      }
    }
    this.#isRunning = false;
  }

  async #untilQuiet(): Promise<void> {
    const waitForQuiet = this.#options.waitForQuiet ?? waitQuietTime;
    while (this.#isWanted) {
      this.#isWanted = false;
      await waitForQuiet();
    }
    this.#isWanted = true;
  }

  readonly #pause = async (): Promise<void> => {
    await this.#options.waitForIdle();
    if (this.#isWanted) {
      throw new Error("A newer image is wanted.");
    }
  };

  async #sendOne(): Promise<void> {
    const { isPublic, draw, upload } = this.#options;
    if (!isPublic()) {
      return;
    }
    const drawn = await drawWithinLimit(draw, this.#pause);
    if (drawn !== null && !this.#isWanted && isPublic()) {
      await upload(drawn.revision, drawn.image);
    }
  }
}
