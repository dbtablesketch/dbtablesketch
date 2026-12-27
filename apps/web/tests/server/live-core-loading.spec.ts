// The app that a server serves runs the core with live editing (D26): `live-core.wasm` opens a
// diagram, and the static app's `core.wasm` is never asked for. The static build has it the other way
// around (scripts/bundle-size.ts, core-wasm-loading.spec.ts).
import { tableCount } from "../e2e/canvas-behavior-pages";
import { recordWasmResponses } from "../e2e/core-wasm-pages";
import { openOnlineShopFromServer } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test("a diagram on a server opens in the core with live editing", async ({ page }) => {
  const wasmResponses = recordWasmResponses(page);
  await openOnlineShopFromServer(page);
  await expect(tableCount(page)).toBeVisible();

  const fileNames = wasmResponses.map((response) =>
    new URL(response.url()).pathname.split("/").at(-1),
  );
  expect(fileNames).toContainEqual(expect.stringMatching(/^live-core_bg\./));
  expect(fileNames.filter((fileName) => fileName?.startsWith("core_bg."))).toEqual([]);
});
