// The manifest of the installed app, its icons and the page's link to it (PG-18.1).
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

import { PNG } from "pngjs";
import { expect, test } from "vitest";

import { webAppIcons } from "./web-app-icons.ts";
import { keepInstallOfferScript, webAppManifest, withManifestLink } from "./web-app-manifest.ts";

const page = readFileSync(new URL("../app.html", import.meta.url), "utf8");

test("PG-18.1 the stable app and the beta are two apps, each within its own path", () => {
  for (const [basePath, appName] of [
    ["/dbtablesketch/app", "DBTableSketch"],
    ["/dbtablesketch/next/app", "DBTableSketch Beta"],
    ["", "DBTableSketch"],
  ] as const) {
    const manifest = webAppManifest(basePath);
    expect(manifest).toMatchObject({
      id: `${basePath}/`,
      start_url: `${basePath}/`,
      scope: `${basePath}/`,
      name: appName,
      short_name: appName,
      display: "standalone",
    });
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith(`${basePath}/web-app-icons/`), icon.src).toBe(true);
    }
  }
});

test("PG-18.1 the icons are PNG files of the sizes the manifest names, one of them maskable", () => {
  expect(webAppManifest("").icons.map(({ sizes, purpose }) => [sizes, purpose])).toEqual([
    ["192x192", "any"],
    ["512x512", "any"],
    ["512x512", "maskable"],
  ]);
  for (const { fileName, pixels, purpose } of webAppIcons) {
    const image = PNG.sync.read(
      readFileSync(new URL(`../../web-app-icons/${fileName}`, import.meta.url)),
    );
    expect([image.width, image.height], fileName).toEqual([pixels, pixels]);
    // The system cuts a maskable icon itself, so its corners are filled.
    expect(image.data[3], fileName).toBe(purpose === "maskable" ? 255 : 0);
  }
});

test("the manifest's colors are design tokens", () => {
  const theme = readFileSync(
    new URL("../../../../packages/ui/src/theme.css", import.meta.url),
    "utf8",
  );
  const lightTheme = theme.slice(theme.indexOf(":root {"), theme.indexOf(".dark {"));
  const manifest = webAppManifest("");
  expect(lightTheme).toContain(`--card: ${manifest.theme_color};`);
  expect(lightTheme).toContain(`--background: ${manifest.background_color};`);
});

test("PG-18.1 the page links the manifest of its own path once, in its head", () => {
  for (const basePath of ["/dbtablesketch/app", "/dbtablesketch/next/app", ""]) {
    const linkedPage = withManifestLink(page, basePath);
    const link = `<link rel="manifest" href="${basePath}/manifest.webmanifest" />`;
    expect(linkedPage.split(link)).toHaveLength(2);
    expect(linkedPage.indexOf(link)).toBeLessThan(linkedPage.indexOf("</head>"));
  }
});

test("PG-18.7 the system learns of .dbts.json files and never of .json, one window for each", () => {
  const { file_handlers: fileHandlers } = webAppManifest("/dbtablesketch/app");
  expect(fileHandlers).toEqual([
    {
      action: "/dbtablesketch/app/",
      accept: { "application/vnd.dbtablesketch+json": [".dbts.json"] },
      launch_type: "multiple-clients",
    },
  ]);
  const accepted = fileHandlers.flatMap(({ accept }) => [
    ...Object.keys(accept),
    ...Object.values(accept).flat(),
  ]);
  expect(accepted).not.toContain(".json");
  expect(accepted).not.toContain("application/json");
});

test("PG-18.6 the page keeps the browser's offer to install, and drops it once installed", () => {
  const pageWindow = Object.assign(new EventTarget(), { keptInstallOffer: undefined as unknown });
  runInNewContext(keepInstallOfferScript, { window: pageWindow });
  expect(withManifestLink(page, "")).toContain(`<script>${keepInstallOfferScript}</script>`);

  const offer = new Event("beforeinstallprompt", { cancelable: true });
  pageWindow.dispatchEvent(offer);
  expect(pageWindow.keptInstallOffer).toBe(offer);
  // The browser then shows no bar of its own.
  expect(offer.defaultPrevented).toBe(true);
  pageWindow.dispatchEvent(new Event("appinstalled"));
  expect(pageWindow.keptInstallOffer).toBeNull();
});

test("a page without the link's place stops the build", () => {
  expect(() => withManifestLink("<html></html>", "")).toThrow("manifest");
});
