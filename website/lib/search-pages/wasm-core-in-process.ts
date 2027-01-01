// The app's WebAssembly core without its workers, for the tests of the DBML examples: DBML is read
// by `dbml.wasm` alone. The modules come from `bun run build:wasm`, in CI from the wasm job.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { CoreHandler } from "@dbtablesketch/core-protocol/conformance";

import {
  type ImportModuleHost,
  inWorkerImportModuleHost,
  type LoadImportModule,
  messageChannelTurns,
} from "../../../apps/web/src/lib/core/import-module-host";
import { createWasmCore, type WasmCoreInstance } from "../../../apps/web/src/lib/core/wasm-core";

const modulesFolder = join(
  import.meta.dir,
  ...["..", "..", "..", "apps", "web", "src", "lib", "core", "wasm-modules"],
);
const modulePath = (moduleName: string) => join(modulesFolder, moduleName, `${moduleName}_bg.wasm`);

export const hasWasmCore = ["core", "dbml"].every((moduleName) =>
  existsSync(modulePath(moduleName)),
);

/** A module's generated glue, instantiated. The path is not a literal, since not every checkout has the file. */
async function loadGlue<Glue>(moduleName: string): Promise<Glue> {
  const glue = (await import(join(modulesFolder, moduleName, `${moduleName}.js`))) as Glue & {
    initSync(options: { module: Uint8Array }): unknown;
  };
  glue.initSync({ module: readFileSync(modulePath(moduleName)) });
  return glue;
}

export async function createWasmCoreInProcess(): Promise<CoreHandler> {
  const { WasmCore } = await loadGlue<{
    WasmCore: { new (appVersion: string): WasmCoreInstance; memoryBytes(): number };
  }>("core");
  const scheduleTurn = messageChannelTurns();
  const inWorkerHost = inWorkerImportModuleHost(loadGlue as LoadImportModule, scheduleTurn);
  // In the app a crash ends the import worker; here it ends the test.
  const importModuleHost: ImportModuleHost = {
    ...(inWorkerHost as ImportModuleHost),
    parse: (parseRequest, bytes, onStep) =>
      inWorkerHost.parse(parseRequest, bytes, (step) => {
        if (step.kind === "crashed") {
          throw new Error(`The module crashed: ${step.reason}`);
        }
        onStep(step);
      }),
  };
  return createWasmCore({
    core: new WasmCore("0.0.0"),
    importModuleHost,
    scheduleTurn,
    memoryBytes: () => WasmCore.memoryBytes(),
  });
}
