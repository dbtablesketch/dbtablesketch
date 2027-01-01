// The lists of what may be counted say the same as the app's own lists, so a new format, database
// or template is counted from the start.
import {
  actionNames,
  pageNames,
  usageChoiceName,
  usageSiteOrigin,
} from "@dbtablesketch/usage-analytics";
import { expect, test } from "vitest";

import { exportFormats } from "#lib/features/import-export/export-formats.ts";
import { diagramTemplates } from "#lib/features/templates/diagram-templates.ts";
import { toolDialects, toolPageNames } from "#lib/features/tools/tool-pages.ts";
import { siteAddressFor } from "#lib/site-address.ts";

import { appUsageChoiceName } from "./usage-choice-name.ts";

test("WS-11.4 the kinds of an action are the app's databases, templates and formats", () => {
  expect(actionNames["diagram created"]).toEqual(toolDialects);
  expect(actionNames["template opened"]).toEqual(diagramTemplates.map(({ id }) => id));
  expect(actionNames["diagram exported"]).toEqual(exportFormats.map(({ id }) => id));
});

test("WS-11.4 every tools page has a name", () => {
  const addresses: string[] = Object.values(pageNames);
  for (const name of toolPageNames) {
    expect(addresses).toContain(`/app/tools/${name}/`);
  }
});

test("WS-11.2 the app and the website keep one answer", () => {
  expect(appUsageChoiceName).toBe(usageChoiceName);
});

test("WS-11.4 addresses are made from the published site's domain", () => {
  const server = { version: "1.0.0", channel: "stable", mode: "server", basePath: "" } as const;
  expect(siteAddressFor({ ...server, origin: "https://diagrams.example" })).toBe(
    `${usageSiteOrigin}/`,
  );
});
