// The app's own build, with the name of a test version (OFFLINE_TEST_VERSION) in the worker that
// writes a diagram's PDF. A new commit changes the names of the files that hold it and of those that
// import them, and that worker is a bundle of its own that imports nothing of the app, so without
// this both versions would have the same one and no test could tell whose code wrote a PDF (PG-18.5).
import { defineConfig, type Plugin } from "vite";

import appConfig from "../../vite.config.ts";

const testVersion = process.env.OFFLINE_TEST_VERSION ?? "";
if (testVersion === "") {
  throw new Error("Build with bun run build:offline-versions, which sets OFFLINE_TEST_VERSION");
}

function testVersionInPdfWorker(): Plugin {
  return {
    name: "dbtablesketch-test-version-in-pdf-worker",
    transform(code, id) {
      if (!id.split("?")[0]?.endsWith("/diagram-pdf/diagram-pdf-worker.ts")) {
        return null;
      }
      return {
        code: `${code}\nglobalThis.offlineTestVersion = ${JSON.stringify(testVersion)};\n`,
        map: null,
      };
    },
  };
}

export default defineConfig((environment) => {
  const appSettings = appConfig(environment);
  return {
    ...appSettings,
    worker: {
      ...appSettings.worker,
      plugins: () => [...(appSettings.worker?.plugins?.() ?? []), testVersionInPdfWorker()],
    },
  };
});
