import { readFileSync } from "node:fs";

import { expect, test } from "@playwright/test";

import { openSample, sides } from "./canvas-behavior-pages";

const appVersion = (
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    version: string;
  }
).version;

for (const side of sides) {
  test(`PG-10.3 SV-09.2 Help > About shows the version and channel and links the exact source and the docs (${side})`, async ({
    page,
  }) => {
    await openSample(page, side);
    await page.getByRole("button", { name: "Help", exact: true }).click();
    await page.getByRole("menuitem", { name: "About DBTableSketch" }).click();
    const about = page.getByRole("dialog", { name: "About DBTableSketch" });
    await expect(about).toBeVisible();
    await expect(about.getByTestId("about-version")).toHaveText(appVersion);
    await expect(about.getByTestId("about-channel")).toHaveText("dev");
    const sourceLink = about.getByRole("link", { name: "Star on GitHub" });
    // A development build made in git links the commit it was built from (SV-09.1).
    await expect(sourceLink).toHaveAttribute(
      "href",
      /^https:\/\/github\.com\/dbtablesketch\/dbtablesketch\/tree\/[0-9a-f]{40}$/,
    );
    await expect(sourceLink).toHaveAttribute("target", "_blank");
    // The docs of the site the app is on (WS-04.3).
    await expect(about.getByRole("link", { name: "Documentation" })).toHaveAttribute(
      "href",
      `${new URL(page.url()).origin}/dbtablesketch/docs/`,
    );
    for (const [name, address] of [
      ["Website", /^https?:\/\/[^/]+\/(?:.*\/)?$/],
      ["What's new", /\/changelog\/$/],
      ["Report a problem", /\/issues\/new\?template=bug_report\.yml$/],
      ["Sponsor", /^https:\/\/dbtablesketch\.com\/sponsor\/$/],
      ["Ask a question", /\/discussions\/categories\/q-a$/],
    ] as const) {
      const link = about.getByRole("link", { name, exact: true });
      await expect(link).toHaveAttribute("href", address);
      await expect(link).toHaveAttribute("target", "_blank");
    }
    await page.keyboard.press("Escape");
    await expect(about).toHaveCount(0);
  });
}
