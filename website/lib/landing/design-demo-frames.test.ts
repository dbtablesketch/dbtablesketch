import { describe, expect, test } from "bun:test";

import { demoFrames, finishedDemoFrame } from "./design-demo-frames";

/** The columns of the code's second table, by name. */
function codeColumnNames(codeLines: readonly string[]): string[] {
  return codeLines
    .filter((line) => line.startsWith("  "))
    .map((line) => line.trim().split(" ")[0] ?? "");
}

describe("the landing page's design demo", () => {
  test("shows the same table and relationship on both sides whenever they are in sync", () => {
    expect(finishedDemoFrame.direction).toBeNull();
    for (const frame of demoFrames.filter((demoFrame) => demoFrame.direction === null)) {
      const canvasColumnNames = frame.canvasTable?.columns.map((column) => column.name) ?? [];
      expect(codeColumnNames(frame.codeLines)).toEqual(canvasColumnNames);
      expect(frame.codeLines.some((line) => line.startsWith("Ref:"))).toBe(
        frame.hasCanvasRelationship,
      );
    }
  });

  test("changes the canvas first when drawing, and the code first when typing", () => {
    const drawnFrame = demoFrames.find((frame) => frame.canvasTable !== null);
    expect(drawnFrame?.direction).toBe("canvas-to-code");
    expect(drawnFrame?.codeLines).toEqual([]);

    const typedFrame = demoFrames.find((frame) => frame.codeLines.includes("  status varchar(20)"));
    expect(typedFrame?.direction).toBe("code-to-canvas");
    expect(typedFrame?.canvasTable?.columns).toHaveLength(2);
    expect(finishedDemoFrame.canvasTable?.columns).toHaveLength(4);
  });
});
