import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { maskableIconSvg } from "./draw-web-app-icons";

const faviconFile = join(import.meta.dir, "..", "apps", "web", "static", "favicon.svg");

test("PG-18.1 the maskable icon is the favicon with a whole background and a smaller drawing", () => {
  const svg = maskableIconSvg(readFileSync(faviconFile, "utf8"));
  expect(svg).toContain('<rect width="32" height="32" fill="#1e293b"/><g transform=');
  expect(svg).toEndWith("</g></svg>");
  expect(() => maskableIconSvg("<svg></svg>")).toThrow("favicon");
});
