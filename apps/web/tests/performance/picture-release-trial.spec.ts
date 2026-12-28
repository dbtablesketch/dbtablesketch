// A trial for PF-04.1 that goes away again: the SVG layers of a real thumbnail are drawn in several
// ways on the page of the 2,000-table diagram, for the log. Decoded SVGs leave whole documents behind,
// and taking those apart makes long tasks.
import { putCursorBehind } from "../e2e/code-mode-pages";
import { expect, test } from "../server/server-fixture";
import { openForPictures } from "./pictures-speed-pages";

type Variant = "as it is" | "source taken away" | "one image" | "quarter layers" | "other process";
type TrialWindow = { keptLayers: string[] };

const variants: Variant[] = [
  "as it is",
  "source taken away",
  "one image",
  "quarter layers",
  "other process",
];

/** Keeps the text of every SVG layer that the app draws. Runs in the page before the app. */
function keepLayers(): void {
  const layers: string[] = [];
  (window as unknown as TrialWindow).keptLayers = layers;
  const PageBlob = window.Blob;
  window.Blob = class extends PageBlob {
    constructor(parts?: BlobPart[], options?: BlobPropertyBag) {
      super(parts, options);
      if (options?.type === "image/svg+xml") {
        layers.push(String(parts![0]));
      }
    }
  };
}

/** Draws the layers twice in one way; answers the long tasks, the time and a sum of the pixels. */
async function drawLayers({ layers, variant }: { layers: string[]; variant: Variant }) {
  const longTasks: number[] = [];
  const observer = new PerformanceObserver((list) => {
    longTasks.push(...list.getEntries().map(({ duration }) => Math.round(duration)));
  });
  observer.observe({ type: "longtask" });
  const idle = () => new Promise<void>((resolve) => requestIdleCallback(() => resolve()));
  const [width, height] = ["width", "height"].map((name) =>
    Number(new RegExp(`<svg[^>]* ${name}="(\\d+)"`).exec(layers[0]!)![1]),
  ) as [number, number];
  const pieces =
    variant === "quarter layers"
      ? layers.flatMap((layer) => {
          const start = layer.indexOf("</defs>") + "</defs>".length;
          const content = layer.slice(start, -"</svg>".length);
          // Cut only between whole tables; the pixels say whether that went well.
          const cuts = [...content.matchAll(/<g data-table=/g)].map(({ index }) => index);
          const places = [1, 2, 3].map((part) => cuts[Math.floor((cuts.length * part) / 4)] ?? 0);
          const ends = [...places.filter((place) => place > 0), content.length];
          let from = 0;
          return ends.map((to) => {
            const piece = `${layer.slice(0, start)}${content.slice(from, to)}</svg>`;
            from = to;
            return piece;
          });
        })
      : layers;
  const startedAt = performance.now();
  let pixels: Uint8ClampedArray = new Uint8ClampedArray();
  for (let round = 0; round < 2; round++) {
    if (variant === "other process") {
      const frame = document.createElement("iframe");
      frame.sandbox.add("allow-scripts");
      frame.style.display = "none";
      frame.srcdoc = `<script>onmessage = async ({ data: { layers, width, height } }) => {
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext("2d", { willReadFrequently: true });
        for (const layer of layers) {
          const url = URL.createObjectURL(new Blob([layer], { type: "image/svg+xml" }));
          const image = new Image(width, height);
          image.src = url;
          await image.decode();
          URL.revokeObjectURL(url);
          context.drawImage(image, 0, 0);
        }
        parent.postMessage({ pixels: context.getImageData(0, 0, width, height).data }, "*");
      }</script>`;
      const loaded = new Promise((resolve) => (frame.onload = resolve));
      document.body.append(frame);
      await loaded;
      const answer = new Promise<Uint8ClampedArray>((resolve) => {
        const hear = ({ source, data }: MessageEvent) => {
          if (source === frame.contentWindow) {
            removeEventListener("message", hear);
            resolve((data as { pixels: Uint8ClampedArray }).pixels);
          }
        };
        addEventListener("message", hear);
      });
      frame.contentWindow!.postMessage({ layers, width, height }, "*");
      pixels = await answer;
      frame.remove();
      continue;
    }
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    let image = new Image(width, height);
    for (const piece of pieces) {
      const url = URL.createObjectURL(new Blob([piece], { type: "image/svg+xml" }));
      if (variant !== "one image") {
        image = new Image(width, height);
      }
      image.src = url;
      await image.decode();
      URL.revokeObjectURL(url);
      await idle();
      context.drawImage(image, 0, 0);
      context.getImageData(0, 0, 1, 1);
      if (variant === "source taken away") {
        image.removeAttribute("src");
      }
      await idle();
    }
    pixels = context.getImageData(0, 0, width, height).data;
  }
  const milliseconds = Math.round(performance.now() - startedAt);
  await new Promise((resolve) => setTimeout(resolve, 3000));
  observer.disconnect();
  let sum = 0;
  for (let index = 0; index < pixels.length; index++) {
    sum = (sum * 31 + pixels[index]!) % 1_000_000_007;
  }
  return { longTasks, milliseconds, sum, pieceCount: pieces.length };
}

test("what drawing the layers of a thumbnail in several ways leaves behind, for the log", async ({
  page,
}) => {
  test.setTimeout(400_000);
  await page.addInitScript(keepLayers);
  const diagramId = await openForPictures(page, "private");
  await putCursorBehind(page, "Note: 'Records of kind 1000");
  const thumbnail = page.waitForResponse(
    (response) => response.request().method() === "PUT" && response.url().includes("/thumbnail?"),
    { timeout: 60_000 },
  );
  await page.keyboard.type(" word");
  await thumbnail;
  const layers = await page.evaluate(() => (window as unknown as TrialWindow).keptLayers);
  expect(layers.length).toBeGreaterThan(50);
  const session = await page.context().newCDPSession(page);
  for (const variant of variants) {
    await page.goto(`/d/${diagramId}`);
    await expect(page.getByTestId("status-bar")).toContainText(" tables", { timeout: 60_000 });
    await page.waitForTimeout(4000);
    const before = await session.send("Memory.getDOMCounters");
    let most = before;
    const sampling = setInterval(() => {
      void session.send("Memory.getDOMCounters").then(
        (counters) => {
          most = counters.nodes > most.nodes ? counters : most;
        },
        () => undefined,
      );
    }, 250);
    const { longTasks, ...drawn } = await page.evaluate(drawLayers, { layers, variant });
    clearInterval(sampling);
    console.log(
      `Trial ${variant}: long tasks ${longTasks.join(", ") || "none"}; ${JSON.stringify(drawn)}; documents ${before.documents} to ${most.documents}, nodes ${before.nodes} to ${most.nodes}`,
    );
  }
});
