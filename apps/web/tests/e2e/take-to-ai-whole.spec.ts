// Copy, ask, paste, look, apply and undo in one go, on the static build. A server's playground and its
// own diagrams take the same way in tests/server/take-to-ai.spec.ts.
import { test } from "@playwright/test";

import { appOrigin } from "../../playwright.config";
import { staticBuildDiagrams } from "./browser-diagrams";
import { autosaveOffStorageState } from "./first-visit-answered";
import { takeShopToAiAndBack } from "./take-to-ai-whole-browser";

test.use({
  viewport: { width: 1600, height: 1000 },
  storageState: autosaveOffStorageState(appOrigin),
});

test("AI-10.1 AI-10.2 AI-10.4 AI-08.3 a question goes out with the schema, and its answer comes back as one step", async ({
  page,
}) => {
  await takeShopToAiAndBack(page, staticBuildDiagrams);
});
