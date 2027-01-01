// The Thread tool of the editor (DS-11): whether it is chosen, the pin that is being put, and sending
// what is typed beside it. It is no change of the diagram, so it selects nothing and is no undo step, and
// nothing is asked of the discussions before Send. It is there with the editor; what takes its input and
// draws the pin is loaded when it is first chosen (DS-13.6).
import type { NewThreadDraft } from "#lib/features/discussions/message-drafts.svelte.ts";
import type { DiscussionsState } from "#lib/features/discussions/discussions-state.svelte.ts";
import type { StartedThread } from "#lib/server-api/discussions-client.ts";

import type { NewPin, Place } from "./pin-places.ts";

export type CanvasWithTool = { tool: "select" | "pan" | "thread" };

export type ThreadToolPorts = {
  canvas: () => CanvasWithTool;
  /** Whether the person may start threads here (DS-11.4). */
  canPlace: () => boolean;
  /** Loads what the tool needs; false when it did not come. */
  load: () => Promise<boolean>;
  /** Calls back once the page has a canvas. */
  whenCanvasShown: (then: () => void) => void;
  /** Shows the pins, among which a new one has to be seen (DS-13.5). */
  showPins: () => void;
  /** The state of the canvas threads with what is typed, null until it is loaded. */
  threads: () => DiscussionsState | null;
  /** Shows the pin of a thread that was just stored. */
  showStarted: (started: StartedThread, pin: Place) => void;
  /** Opens that thread beside its pin, in place of the field. */
  openStarted: (started: StartedThread) => void;
  /** Closes the thread that is open beside another pin. */
  closeOpenThread: () => void;
  tellNotLoaded: () => void;
};

export class ThreadTool {
  /** The pin with the field beside it, null while there is none. */
  newPin = $state.raw<NewPin | null>(null);
  /** The pin that the arrow keys move before Enter puts it (DS-11.5). */
  aimedPin = $state.raw<NewPin | null>(null);
  /** Where the pin was last, which counts once its object is gone. */
  lastSpot: Place = { x: 0, y: 0 };

  readonly #ports: ThreadToolPorts;

  constructor(ports: ThreadToolPorts) {
    this.#ports = ports;
  }

  get canPlace(): boolean {
    return this.#ports.canPlace();
  }

  get isChosen(): boolean {
    return this.canPlace && this.#ports.canvas().tool === "thread";
  }

  /** Whether the canvas shows anything of it. */
  get isInUse(): boolean {
    return this.isChosen || this.newPin !== null;
  }

  /** What is typed beside the pin, or was typed beside the last one. */
  get draft(): NewThreadDraft | null {
    return this.#ports.threads()?.drafts.newCanvasThread ?? null;
  }

  /**
   * Chooses the tool once it is loaded: until then a click would select what is under it. Whoever chose
   * another tool meanwhile keeps that one.
   */
  async choose(): Promise<void> {
    const { canvas, load, showPins, tellNotLoaded, whenCanvasShown } = this.#ports;
    const toolBefore = canvas().tool;
    if (!this.canPlace) {
      return;
    }
    if (!(await load())) {
      tellNotLoaded();
      return;
    }
    if (this.canPlace && canvas().tool === toolBefore) {
      whenCanvasShown(() => {
        canvas().tool = "thread";
        showPins();
      });
    }
  }

  leave(): void {
    this.aimedPin = null;
    if (this.#ports.canvas().tool === "thread") {
      this.#ports.canvas().tool = "select";
    }
  }

  /**
   * Puts the pin with its field. While there is one already it goes away when nothing is typed, and
   * stays otherwise. Answers whether there is a new one.
   */
  put(newPin: NewPin, spot: Place): boolean {
    const { draft } = this;
    if (draft === null || draft.sending !== null) {
      return false;
    }
    if (this.newPin !== null) {
      if (!draft.isUnsent) {
        this.close();
      }
      return false;
    }
    this.aimedPin = null;
    this.lastSpot = spot;
    this.#ports.closeOpenThread();
    this.newPin = newPin;
    draft.setAnchor(newPin.anchor);
    return true;
  }

  /** Takes the pin away. What was typed stays, and is there again beside the next one. */
  close(): void {
    this.newPin = null;
  }

  /** Stores the thread and goes back to the Select tool; null when it was not stored. */
  async send(): Promise<StartedThread | null> {
    const { newPin: sentPin } = this;
    const threads = this.#ports.threads();
    if (sentPin === null || threads === null) {
      return null;
    }
    const started = await threads.startCanvasThread(sentPin.pin);
    if (started === null) {
      // Closed meanwhile, it shows again with what was typed and why it was not stored.
      this.newPin ??= sentPin;
      return null;
    }
    this.#ports.showStarted(started, sentPin.pin);
    // Closed meanwhile, it stays closed.
    if (this.newPin === sentPin) {
      this.newPin = null;
      this.#ports.openStarted(started);
    }
    this.leave();
    return started;
  }

  /** Sends it about the whole diagram, from a free pin at the same spot: its object is gone (DS-05.5). */
  sendFromFreePin(): Promise<StartedThread | null> {
    const { draft } = this;
    if (draft !== null && draft.sending === null && this.newPin !== null) {
      this.newPin = { anchor: { kind: "diagram" }, pin: this.lastSpot };
      draft.setAnchor(this.newPin.anchor);
    }
    return this.send();
  }

  /**
   * The person may not start threads any more: the tool and an empty field go. Typed text stays to be
   * copied. Answers whether something of the tool was there.
   */
  takeAway(): boolean {
    const wasThere = this.newPin !== null || this.#ports.canvas().tool === "thread";
    this.leave();
    if (!this.draft?.isUnsent) {
      this.close();
    }
    return wasThere;
  }
}
