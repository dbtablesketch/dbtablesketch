// When a message counts as seen (DS-03.5), with a pretend observer and page.
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { whenSeen } from "./seen-messages.ts";

const endOfMessage = {} as HTMLElement;

class PretendPage extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  show(visibility: DocumentVisibilityState): void {
    this.visibilityState = visibility;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

let pretendPage: PretendPage;
let tellInView: (isIntersecting: boolean) => void;
const disconnect = vi.fn();

beforeEach(() => {
  pretendPage = new PretendPage();
  disconnect.mockClear();
  vi.stubGlobal("document", pretendPage);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      readonly disconnect = disconnect;
      readonly observe = vi.fn();

      constructor(onChange: (entries: { isIntersecting: boolean }[]) => void) {
        tellInView = (isIntersecting) => onChange([{ isIntersecting }]);
      }
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("DS-03.5 a message is seen once its end is in view, and not before", () => {
  const onSeen = vi.fn();
  whenSeen(onSeen)(endOfMessage);
  tellInView(false);
  pretendPage.show("visible");
  expect(onSeen).not.toHaveBeenCalled();
  tellInView(true);
  expect(onSeen).toHaveBeenCalledTimes(1);
});

test("DS-03.5 in a hidden page nothing is seen until it is visible again", () => {
  const onSeen = vi.fn();
  pretendPage.show("hidden");
  whenSeen(onSeen)(endOfMessage);
  tellInView(true);
  expect(onSeen).not.toHaveBeenCalled();
  pretendPage.show("visible");
  expect(onSeen).toHaveBeenCalledTimes(1);
});

test("DS-03.5 a message that is gone from the page is not seen any more", () => {
  const onSeen = vi.fn();
  const stop = whenSeen(onSeen)(endOfMessage);
  tellInView(true);
  stop();
  pretendPage.show("visible");
  expect(onSeen).toHaveBeenCalledTimes(1);
  expect(disconnect).toHaveBeenCalledTimes(1);
});
