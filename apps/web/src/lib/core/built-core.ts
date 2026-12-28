// The core of the static app as the build has it: `core.wasm`, its worker (wasm-core-worker.ts) and
// that worker's script. The build for a server takes built-live-core.ts in the place of this file
// (`coreOfAppMode` in vite.config.ts), so neither build has the other's module (D26, D11).
import { compiledModuleLoader, compileModule } from "./import-module-loading";
import coreWorkerScriptUrl from "./wasm-core-worker.ts?worker&url";

/** The core's module, loaded once per page for every core worker. */
export const coreModule = compiledModuleLoader(() =>
  compileModule(new URL("./wasm-modules/core/core_bg.wasm", import.meta.url)),
);

/** The address of the built worker, which the page keeps in memory (core-worker-script.ts). */
export { coreWorkerScriptUrl };

/** Starts the worker from its built address. */
export function startBuiltCoreWorker(): Worker {
  // Vite reads the `new URL` form's options as written, so they stay inline.
  return new Worker(new URL("./wasm-core-worker.ts", import.meta.url), {
    type: "module",
    name: "dbtablesketch-core",
  });
}
