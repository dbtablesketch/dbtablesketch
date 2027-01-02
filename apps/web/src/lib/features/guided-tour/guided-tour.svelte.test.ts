import { describe, expect, test } from "vitest";

import { GuidedTour } from "./guided-tour.svelte.ts";
import { tourSteps } from "./tour-steps.ts";

function tourAtLastStep(): GuidedTour {
  const tour = new GuidedTour(tourSteps({ isOnServer: false }));
  while (!tour.isLastStep) {
    tour.next();
  }
  tour.next();
  return tour;
}

describe("the steps of the tour", () => {
  test("NV-10.4 there are nine, and sharing is the tenth on a server", () => {
    const stepIds = tourSteps({ isOnServer: false }).map((step) => step.id);
    expect(stepIds).toEqual([
      "tables",
      "canvas",
      "relationship",
      "inspector",
      "code",
      "import",
      "export",
      "issues",
      "saving",
    ]);
    expect(tourSteps({ isOnServer: true }).map((step) => step.id)).toEqual([...stepIds, "sharing"]);
  });

  test("NV-10.4 each has one or two sentences", () => {
    for (const { id, text } of tourSteps({ isOnServer: true })) {
      const sentenceCount = text.split(/\.(?:\s|$)/).filter((sentence) => sentence !== "").length;
      expect(sentenceCount, id).toBeGreaterThanOrEqual(1);
      expect(sentenceCount, id).toBeLessThanOrEqual(2);
    }
  });
});

describe("GuidedTour", () => {
  test("NV-10.5 begins at the first step, which Back does not leave", () => {
    const tour = new GuidedTour(tourSteps({ isOnServer: false }));
    tour.back();
    expect(tour.step?.id).toBe("tables");
    expect(tour.stepNumber).toBe(1);
    expect(tour.isFirstStep).toBe(true);
  });

  test("WS-11.4 tells when it was finished, and not when it was skipped at the last step", () => {
    let finishedCount = 0;
    for (const end of ["skip", "finish"] as const) {
      const tour = new GuidedTour(tourSteps({ isOnServer: false }), () => (finishedCount += 1));
      tour.finish();
      while (!tour.isLastStep) {
        tour.next();
      }
      tour[end]();
      expect(finishedCount).toBe(end === "finish" ? 1 : 0);
    }
  });

  test("NV-10.5 goes forth and back", () => {
    const tour = new GuidedTour(tourSteps({ isOnServer: false }));
    tour.next();
    tour.next();
    expect(tour.step?.id).toBe("relationship");
    tour.back();
    expect(tour.step?.id).toBe("canvas");
  });

  test("NV-10.5 Next stays at the last step, and Finish ends the tour there alone", () => {
    const tour = tourAtLastStep();
    expect(tour.step?.id).toBe("saving");
    expect(tour.isLastStep).toBe(true);
    tour.back();
    tour.finish();
    expect(tour.hasEnded).toBe(false);
    tour.next();
    tour.finish();
    expect(tour.hasEnded).toBe(true);
    expect(tour.step).toBeNull();
  });

  test("NV-10.5 Skip tour ends it at any step, and the next time begins at the first", () => {
    const tour = new GuidedTour(tourSteps({ isOnServer: false }));
    tour.next();
    tour.skip();
    expect(tour.hasEnded).toBe(true);
    tour.next();
    tour.back();
    expect(tour.step).toBeNull();
    tour.start();
    expect(tour.hasEnded).toBe(false);
    expect(tour.step?.id).toBe("tables");
  });
});
