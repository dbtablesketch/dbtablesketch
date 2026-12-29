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
    const emptyIndex = demoFrames.findIndex(
      (frame) => frame.canvasTable === null && frame.codeLines.length === 0,
    );
    const drawnFrames = demoFrames.slice(emptyIndex);
    const drawnFrame = drawnFrames.find((frame) => frame.canvasTable !== null);
    expect(drawnFrame?.direction).toBe("canvas-to-code");
    expect(drawnFrame?.codeLines).toEqual([]);

    const typedFrame = drawnFrames.find((frame) =>
      frame.codeLines.includes("  status varchar(20)"),
    );
    expect(typedFrame?.direction).toBe("code-to-canvas");
    expect(typedFrame?.canvasTable?.columns).toHaveLength(2);
    expect(finishedDemoFrame.canvasTable?.columns).toHaveLength(4);
  });

  test("ends exactly as it starts, so the loop has no visible end", () => {
    expect(demoFrames.at(-1)).toEqual(finishedDemoFrame);
    // The first frame only brings the pointer back to the finished diagram.
    const firstFrame = demoFrames[0]!;
    expect({ ...firstFrame, isPointerVisible: false, durationMs: 0 }).toEqual({
      ...finishedDemoFrame,
      durationMs: 0,
    });
  });

  test("takes the table and its code away only after they have faded out", () => {
    for (const [index, frame] of demoFrames.entries()) {
      const nextFrame = demoFrames[(index + 1) % demoFrames.length]!;
      if (frame.canvasTable !== null && nextFrame.canvasTable === null) {
        expect(frame.isCanvasLeaving).toBe(true);
      }
      if (frame.codeLines.length > 0 && nextFrame.codeLines.length === 0) {
        expect(frame.isCodeLeaving).toBe(true);
      }
      // The pointer moves only while it can be seen, never in a jump.
      if (!nextFrame.isPointerVisible) {
        expect(nextFrame.pointer).toEqual(frame.pointer);
      }
    }
  });
});
