// The core worker of the static app: the Rust core from `core.wasm` (CR-04), started by
// startCoreWorker (built-core.ts).
import { serveWasmCore } from "./serve-wasm-core";
import initCoreModule, { WasmCore } from "./wasm-modules/core/core.js";

serveWasmCore(initCoreModule, WasmCore);
