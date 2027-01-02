// The page of a notification's last link on fake requests (AC-06.6).
import { expect, test, vi } from "vitest";

import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { UnsubscribeState } from "./unsubscribe-state.svelte.ts";

const token = "diagram_shared.bea.signature";

function stateWith(refusal?: AuthRequestError) {
  const unsubscribe = vi.fn<(token: string) => Promise<void>>(async () => {
    if (refusal !== undefined) {
      throw refusal;
    }
  });
  return { state: new UnsubscribeState({ unsubscribe }), unsubscribe };
}

test("AC-06.6 opening the link sends nothing, and the button turns its kind off once", async () => {
  const { state, unsubscribe } = stateWith();
  state.open(token);
  expect(state.view).toEqual({ step: "question", kind: "diagram_shared" });
  expect(unsubscribe).not.toHaveBeenCalled();
  await Promise.all([state.turnOff(), state.turnOff()]);
  expect(unsubscribe).toHaveBeenCalledExactlyOnceWith(token);
  expect(state.view).toEqual({ step: "stopped", kind: "diagram_shared" });
});

test("AC-06.6 a changed token, one of no kind and none at all turn nothing off", async () => {
  const { state, unsubscribe } = stateWith(
    new AuthRequestError({ code: "unsubscribe_link_not_found", message: "Gone.", status: 404 }),
  );
  state.open(token);
  await state.turnOff();
  expect(state.view).toEqual({ step: "link-not-working" });
  state.open("something_else.bea.signature");
  expect(state.view).toEqual({ step: "link-not-working" });
  state.open("");
  expect(state.view).toEqual({ step: "link-missing" });
  await state.turnOff();
  expect(unsubscribe).toHaveBeenCalledOnce();
});

test("AC-06.6 after a lost connection the button still works", async () => {
  const { state, unsubscribe } = stateWith();
  unsubscribe.mockRejectedValueOnce(
    new AuthRequestError({ code: "unreachable", message: "No connection.", status: 0 }),
  );
  state.open(token);
  await state.turnOff();
  expect(state.view.step).toBe("question");
  expect(state.problem).toBe("No connection.");
  await state.turnOff();
  expect(state.view.step).toBe("stopped");
  expect(state.problem).toBeNull();
});
