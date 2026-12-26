import { nextTask } from "./next-task.ts";

/** Work whose steps each run in a task of their own; starting anew drops what still waits. */
export class WaitingWork {
  #startCount = 0;

  async start(...steps: (() => void)[]): Promise<void> {
    const start = ++this.#startCount;
    for (const step of steps) {
      await nextTask();
      if (start !== this.#startCount) {
        return;
      }
      step();
    }
  }

  drop(): void {
    this.#startCount += 1;
  }
}
