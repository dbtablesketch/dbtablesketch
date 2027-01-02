// The Transport to a core in a Web Worker (09-core-interface.md, Pieces). File bytes are moved
// to the worker, not copied, so the caller's ArrayBuffer is empty afterwards. A large answer comes in
// parts (render-answer-parts.ts), and the listeners hear it once it is whole.
import type { CoreMessage } from "@dbtablesketch/core-protocol";
import type { Transport } from "@dbtablesketch/core-protocol/conformance";

import { messageJoiner, type RenderAnswerPart } from "./render-answer-parts";
import { transferablesOf } from "./transferables";

export type WorkerTransport = Transport & {
  /** Called when the worker fails (an uncaught error or a message it cannot read). */
  onFailure(listener: (problem: string) => void): () => void;
};

export function workerTransport(worker: Worker): WorkerTransport {
  const messageListeners = new Set<(message: CoreMessage) => void>();
  const joinMessages = messageJoiner();
  const onWorkerMessage = (event: MessageEvent<CoreMessage | RenderAnswerPart>) => {
    const message = joinMessages(event.data);
    if (message === null) {
      return;
    }
    for (const listener of [...messageListeners]) {
      // One that an earlier listener took away hears nothing more.
      if (messageListeners.has(listener)) {
        listener(message);
      }
    }
  };
  const failureListeners = new Set<(problem: string) => void>();
  const reportFailure = (problem: string) => {
    for (const listener of failureListeners) {
      listener(problem);
    }
  };
  const onError = (event: ErrorEvent) => {
    reportFailure(event.message || "The core worker stopped with an error");
  };
  const onMessageError = () => {
    reportFailure("The core worker sent a message that could not be read");
  };
  worker.addEventListener("message", onWorkerMessage);
  worker.addEventListener("error", onError);
  worker.addEventListener("messageerror", onMessageError);
  return {
    send(message) {
      worker.postMessage(message, transferablesOf(message.payload));
    },
    onMessage(listener) {
      messageListeners.add(listener);
      return () => messageListeners.delete(listener);
    },
    onFailure(listener) {
      failureListeners.add(listener);
      return () => failureListeners.delete(listener);
    },
    close() {
      worker.removeEventListener("message", onWorkerMessage);
      messageListeners.clear();
      worker.removeEventListener("error", onError);
      worker.removeEventListener("messageerror", onMessageError);
      failureListeners.clear();
      worker.terminate();
    },
  };
}
