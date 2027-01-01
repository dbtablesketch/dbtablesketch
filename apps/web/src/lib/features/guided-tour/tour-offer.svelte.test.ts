import { expect, test } from "vitest";

import { TourOffer } from "./tour-offer.svelte.ts";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (name: string) => values.get(name) ?? null,
    setItem: (name: string, value: string) => void values.set(name, value),
  };
}

test("NV-10.1 the offer is open until it is answered, and then for good", () => {
  const storage = memoryStorage();
  const offer = new TourOffer(null, storage);
  expect(offer.isAnswered).toBe(false);
  expect(new TourOffer(null, storage).isAnswered).toBe(false);
  offer.answer();
  expect(offer.isAnswered).toBe(true);
  expect(new TourOffer(null, storage).isAnswered).toBe(true);
});

test("NV-10.1 each account has an answer of its own", () => {
  const storage = memoryStorage();
  new TourOffer("shibbir", storage).answer();
  expect(new TourOffer("shibbir", storage).isAnswered).toBe(true);
  expect(new TourOffer("raihan", storage).isAnswered).toBe(false);
  expect(new TourOffer(null, storage).isAnswered).toBe(false);
});

test("NV-10.1 with blocked storage the answer lasts for the page", () => {
  const blocked = () => {
    throw new DOMException("Blocked", "SecurityError");
  };
  for (const storage of [null, { getItem: blocked, setItem: blocked }]) {
    const offer = new TourOffer(null, storage);
    expect(offer.isAnswered).toBe(false);
    offer.answer();
    expect(offer.isAnswered).toBe(true);
  }
});
