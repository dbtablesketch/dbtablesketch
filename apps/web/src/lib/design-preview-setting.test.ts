import { describe, expect, test } from "vitest";

import { hasDesignPreview } from "./design-preview-setting";

describe("the design preview's setting", () => {
  test("DR-08.6 bun run dev has the design preview, whatever is set", () => {
    expect(hasDesignPreview("serve", {})).toBe(true);
    expect(hasDesignPreview("serve", { PUBLIC_APP_CHANNEL: "stable" })).toBe(true);
    expect(hasDesignPreview("serve", { PUBLIC_DESIGN_PREVIEW: "false" })).toBe(true);
  });

  test("DR-08.6 a build has none on any channel unless PUBLIC_DESIGN_PREVIEW is true", () => {
    for (const channel of [undefined, "dev", "beta", "stable"]) {
      for (const setting of [undefined, "", "false", "1"]) {
        expect(
          hasDesignPreview("build", {
            PUBLIC_APP_CHANNEL: channel,
            PUBLIC_DESIGN_PREVIEW: setting,
          }),
        ).toBe(false);
      }
    }
  });

  test("DR-08.6 PUBLIC_DESIGN_PREVIEW=true gives a build the preview, but never a stable one", () => {
    expect(hasDesignPreview("build", { PUBLIC_DESIGN_PREVIEW: "true" })).toBe(true);
    expect(
      hasDesignPreview("build", { PUBLIC_DESIGN_PREVIEW: "true", PUBLIC_APP_CHANNEL: "stable" }),
    ).toBe(false);
  });
});
