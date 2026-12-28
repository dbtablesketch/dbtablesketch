// The core of the app that a server serves: `live-core.wasm`, the core with live editing (D26), its
// worker (live-core-worker.ts) and that worker's script. The build for a server has this file in the
// place of built-core.ts (`coreOfAppMode` in vite.config.ts), and the static build has nothing of it.
import { compiledModuleLoader, compileModule } from "./import-module-loading";
import coreWorkerScriptUrl from "./live-core-worker.ts?worker&url";

/** The core's module, loaded once per page for every core worker. */
export const coreModule = compiledModuleLoader(() =>
  compileModule(new URL("./wasm-modules/live-core/live-core_bg.wasm", import.meta.url)),
);

/** The address of the built worker, which the page keeps in memory (core-worker-script.ts). */
export { coreWorkerScriptUrl };

/** Starts the worker from its built address. */
export function startBuiltCoreWorker(): Worker {
  // Vite reads the `new URL` form's options as written, so they stay inline.
  return new Worker(new URL("./live-core-worker.ts", import.meta.url), {
    type: "module",
    name: "dbtablesketch-core",
  });
}
