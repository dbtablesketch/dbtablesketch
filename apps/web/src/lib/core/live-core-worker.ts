// The core worker of the app that a server serves: as wasm-core-worker.ts, with the core that has
// live editing (`live-core.wasm`, D26).
import { serveWasmCore } from "./serve-wasm-core";
import initCoreModule, { WasmCore } from "./wasm-modules/live-core/live-core.js";

serveWasmCore(initCoreModule, WasmCore);
