// The link to a discussion (DS-02.5).
import { expect, test } from "vitest";

import { newObjectId } from "#lib/core";

import { discussionAddress, isThreadId, takeAskedDiscussion } from "./discussion-address.ts";

const diagramAddress = new URL("https://example.test/app/d/shop");

test("DS-02.5 the link names the diagram and the discussion, which the editor takes off it", () => {
  const threadId = newObjectId();
  const address = discussionAddress(diagramAddress, threadId);
  expect(address.href).toBe(`https://example.test/app/d/shop?discussion=${threadId}`);
  const taken = takeAskedDiscussion(address.href);
  expect(taken?.asked).toBe(threadId);
  expect(taken?.address.href).toBe(diagramAddress.href);
});

test("DS-02.5 the rest of the address stays, and one without a discussion asks for nothing", () => {
  const address = discussionAddress(new URL("?table=orders", diagramAddress), "x");
  expect(takeAskedDiscussion(address.href)?.address.search).toBe("?table=orders");
  expect(takeAskedDiscussion(diagramAddress.href)).toBeNull();
});

test("DS-02.5 only a UUID can be the id of a discussion", () => {
  const threadId = newObjectId();
  expect(isThreadId(threadId)).toBe(true);
  expect(isThreadId(threadId.toUpperCase())).toBe(true);
  for (const text of ["", "x", `${threadId}/read`, ` ${threadId}`, "../../auth/session"]) {
    expect(isThreadId(text)).toBe(false);
  }
});
