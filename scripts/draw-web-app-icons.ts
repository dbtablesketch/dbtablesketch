// Draws the installed app's icons (PG-18.1) and the website's PNG icons from the favicon, as PNG files
// that are committed. Run it again only when the favicon changes, on macOS, whose `sips` turns an SVG into a PNG.
//
//     bun scripts/draw-web-app-icons.ts
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { webAppIcons, webAppIconsFolder } from "../apps/web/src/lib/web-app-icons";

const appFolder = join(import.meta.dir, "..", "apps", "web");

/**
 * The website's icons beside its icon.svg, by the names Next.js links in every page: a PNG for what
 * reads no SVG, and the one of a phone's home screen, which cuts the corners itself.
 */
const websiteIcons = [
  { fileName: "icon1.png", pixels: 192, purpose: "any" },
  { fileName: "apple-icon.png", pixels: 180, purpose: "maskable" },
] as const;

/**
 * The favicon for a system that cuts the icon to a shape of its own: the background fills the whole
 * square, and the drawing is small enough for the circle of 80% that is never cut (its corners are
 * 14.9 of 16 away from the middle, and 11.9 at this size).
 */
export function maskableIconSvg(faviconSvg: string): string {
  const favicon = /^(<svg [^>]*>)(<rect width="32" height="32") rx="\d+"([^>]*\/>)(.*)<\/svg>\s*$/s;
  const parts = favicon.exec(faviconSvg);
  if (parts === null) {
    throw new Error("The favicon does not begin with its rounded background any more");
  }
  const [, svgStart, backgroundStart, backgroundEnd, drawing] = parts;
  return `${svgStart}${backgroundStart}${backgroundEnd}<g transform="translate(3.2 3.2) scale(0.8)">${drawing}</g></svg>`;
}

if (import.meta.main) {
  const faviconSvg = readFileSync(join(appFolder, "static", "favicon.svg"), "utf8");
  const iconsFolder = join(appFolder, webAppIconsFolder);
  const drawingFolder = mkdtempSync(join(tmpdir(), "dbtablesketch-icons-"));
  mkdirSync(iconsFolder, { recursive: true });
  const websiteFolder = join(import.meta.dir, "..", "website", "app");
  const icons = [
    ...webAppIcons.map((icon) => ({ ...icon, folder: iconsFolder })),
    ...websiteIcons.map((icon) => ({ ...icon, folder: websiteFolder })),
  ];
  for (const { fileName, pixels, purpose, folder } of icons) {
    const svgFile = join(drawingFolder, `${fileName}.svg`);
    writeFileSync(svgFile, purpose === "maskable" ? maskableIconSvg(faviconSvg) : faviconSvg);
    const size = String(pixels);
    execFileSync("sips", [
      ...["--setProperty", "format", "png", "--resampleHeightWidth", size, size],
      ...[svgFile, "--out", join(folder, fileName)],
    ]);
  }
  rmSync(drawingFolder, { recursive: true });
}
