// The WebAssembly cores for tests that hold to both: the static app's and the one of a server (D26),
// each started with its import worker as the app starts it. A test runs without a build, so nothing
// puts built-live-core.ts in the place of built-core.ts here.
import {
  coreModule as liveCoreModule,
  startBuiltCoreWorker as startLiveCoreWorker,
} from "./built-live-core";
import { startWasmCoreWorkers } from "./start-core-worker";
import type { WorkerTransport } from "./worker-transport";

export const startStaticCoreWorkers = (): WorkerTransport => startWasmCoreWorkers();

export const startLiveCoreWorkers = (): WorkerTransport =>
  startWasmCoreWorkers(startLiveCoreWorker(), liveCoreModule);

export const coresUnderTest = [
  { moduleName: "core.wasm", startWorkers: startStaticCoreWorkers },
  { moduleName: "live-core.wasm", startWorkers: startLiveCoreWorkers },
];
