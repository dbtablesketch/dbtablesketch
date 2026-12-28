// Which revision a thumbnail shows (PF-04.3). What is drawn is compared in the browser
// (tests/server/pictures-look.spec.ts).
import { expect, test, vi } from "vitest";

import type { DiagramThumbnailSource } from "./diagram-thumbnail-image.ts";

vi.mock("#lib/features/canvas-ui/image-export/rasterize-image.ts", () => ({
  rasterizeSvgLayers: async (_layers: unknown, { pause }: { pause: () => Promise<void> }) => {
    await pause();
    return new Blob(["image"], { type: "image/webp" });
  },
}));
vi.mock("#lib/features/import-export/editor-export-source.ts", () => ({
  drawingOptionsOf: () => ({}),
}));
vi.mock("#lib/features/canvas-ui/image-export/diagram-svg.ts", () => ({
  diagramImageSize: () => ({ width: 800, height: 600 }),
  diagramSvgLayers: () => [],
}));

const { renderDiagramThumbnail } = await import("./diagram-thumbnail-image.ts");

/** A diagram whose saved revision `server` has, with what happens while it is read and drawn. */
function sourceOn(
  server: { revision: number | null },
  happenings: { whileSaving?: () => void; whileReading?: () => void; whileDrawing?: () => void },
): DiagramThumbnailSource {
  return {
    session: {
      renderInParts: async () => {
        happenings.whileReading?.();
        return [];
      },
    } as unknown as DiagramThumbnailSource["session"],
    index: { entries: new Map([["orders", {}]]) } as unknown as DiagramThumbnailSource["index"],
    canvasLook: () => ({ gridStyle: "lines", lineLabels: "none" }),
    whenSaved: async () => happenings.whileSaving?.(),
    savedRevision: () => server.revision,
    steps: {
      pause: async () => happenings.whileDrawing?.(),
      signal: new AbortController().signal,
    },
  };
}

test("PF-04.3 a thumbnail has the revision that was read, not a later one", async () => {
  const server: { revision: number | null } = { revision: null };
  const drawn = await renderDiagramThumbnail(
    sourceOn(server, {
      whileSaving: () => (server.revision = 4),
      whileReading: () => (server.revision = 5),
      whileDrawing: () => (server.revision = 6),
    }),
  );
  expect(drawn).toMatchObject({ revision: 5 });
});

test("PF-04.3 a diagram with a change that the server does not have is not drawn", async () => {
  const server: { revision: number | null } = { revision: 4 };
  const drawn = await renderDiagramThumbnail(
    sourceOn(server, { whileReading: () => (server.revision = null) }),
  );
  expect(drawn).toBe("unsaved");
});
