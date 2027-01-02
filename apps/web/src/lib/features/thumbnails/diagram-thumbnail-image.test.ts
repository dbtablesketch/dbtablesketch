// Which revision a thumbnail shows (PF-04.3), and how large it is drawn (DM-01.6). What is drawn is compared in the browser
// (tests/server/pictures-look.spec.ts).
import { expect, test, vi } from "vitest";

import type { DiagramThumbnailSource } from "./diagram-thumbnail-image.ts";
import type { ThumbnailFormat } from "./thumbnail-format.ts";

/** The format of the browser, the scales drawn so far, and how many of the next files are too large. */
const browser = vi.hoisted(() => ({
  format: {
    mediaType: "image/webp",
    qualities: [0.82, 0.6],
    sizes: [1],
  } as ThumbnailFormat,
  drawnScales: [] as number[],
  tooLargeCount: 0,
}));

vi.mock("#lib/features/canvas-ui/image-export/rasterize-image.ts", () => ({
  rasterizeSvgLayers: async (
    _layers: unknown,
    { pause }: { pause: () => Promise<void> },
    { mediaType }: { mediaType: string },
  ) => {
    await pause();
    browser.tooLargeCount -= 1;
    return browser.tooLargeCount >= 0 ? null : new Blob(["image"], { type: mediaType });
  },
}));
vi.mock("./thumbnail-format.ts", () => ({ thumbnailFormatOfBrowser: async () => browser.format }));
vi.mock("#lib/features/import-export/editor-export-source.ts", () => ({
  drawingOptionsOf: ({ scale }: { scale: number }) => ({ scale }),
}));
vi.mock("#lib/features/canvas-ui/image-export/diagram-svg.ts", () => ({
  diagramImageSize: () => ({ width: 800, height: 600 }),
  diagramSvgLayers: (_render: unknown, { scale }: { scale: number }) => {
    browser.drawnScales.push(scale);
    return [];
  },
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

test("DM-01.6 a PNG that is too large is drawn smaller until the server takes it", async () => {
  browser.format = { mediaType: "image/png", qualities: [undefined], sizes: [1, 0.75, 0.5, 0.25] };
  browser.drawnScales = [];
  browser.tooLargeCount = 2;
  const drawn = await renderDiagramThumbnail(sourceOn({ revision: 4 }, {}));
  expect(drawn).toMatchObject({ revision: 4, image: { type: "image/png" } });
  // 800 by 600 units fit 400 pixels of height at two thirds.
  expect(browser.drawnScales.map((scale) => scale.toFixed(2))).toEqual(["0.67", "0.50", "0.33"]);
});

test("PF-04.3 a diagram with a change that the server does not have is not drawn", async () => {
  const server: { revision: number | null } = { revision: 4 };
  const drawn = await renderDiagramThumbnail(
    sourceOn(server, { whileReading: () => (server.revision = null) }),
  );
  expect(drawn).toBe("unsaved");
});
