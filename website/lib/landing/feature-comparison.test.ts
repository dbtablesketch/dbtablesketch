import { describe, expect, test } from "bun:test";

import { comparedFeatureGroups, hasServerAi, inNextReleaseText } from "./feature-comparison";
import { designDatabases, exportFormats, importFormats } from "./product-facts";

const featuresOf = (version: string) =>
  comparedFeatureGroups(version).flatMap((group) => group.features);

const groupText = (version: string, groupName: string) =>
  comparedFeatureGroups(version)
    .find((group) => group.name === groupName)!
    .features.map((feature) => feature.name)
    .join("\n");

describe("the comparison of every feature", () => {
  test("names each feature once in its group, and each group once", () => {
    const groups = comparedFeatureGroups("0.1.0-beta.3");
    expect(new Set(groups.map((group) => group.name)).size).toBe(groups.length);
    for (const group of groups) {
      expect(group.features.length).toBeGreaterThan(0);
      const names = group.features.map((feature) => feature.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  test("says what the shown server release does not have yet, and leaves out what nobody has", () => {
    const released = featuresOf("0.1.0-beta.3");
    const askAnyChat = "Ask any AI chat about your diagram";
    expect(released.find((feature) => feature.name === askAnyChat)?.server).toBe(inNextReleaseText);
    expect(released.some((feature) => feature.name.startsWith("API "))).toBe(false);

    for (const version of ["0.1.0-beta.4", "0.1.0-beta.10", "0.1.0", "1.0.0"]) {
      const next = featuresOf(version);
      expect(next.find((feature) => feature.name === askAnyChat)?.server).toBe(true);
      expect(next.filter((feature) => feature.name.startsWith("API "))).toHaveLength(2);
    }
    for (const version of ["0.1.0-beta.10", "0.1.0", "1.0.0"]) {
      const latest = featuresOf(version);
      expect(latest.some((feature) => feature.server === inNextReleaseText)).toBe(false);
    }
  });

  test("a server has its own AI from the release after 0.1.0-beta.3 on", () => {
    expect(hasServerAi("0.1.0-beta.3")).toBe(false);
    for (const version of ["0.1.0-beta.4", "0.1.0-beta.10", "0.1.0", "1.0.0"]) {
      expect(hasServerAi(version)).toBe(true);
    }
  });

  test("a feature is in one edition at least", () => {
    for (const feature of featuresOf("1.0.0")) {
      expect(feature.browser !== false || feature.server !== false).toBe(true);
    }
  });

  test("lists every database, and every import and export format of the app", () => {
    for (const database of designDatabases) {
      expect(groupText("1.0.0", "Databases").split("\n")).toContain(database.name);
    }
    for (const name of ["SQL", "DBML", "Rails schema.rb"]) {
      expect(importFormats.some((format) => format.name === name)).toBe(true);
      expect(groupText("1.0.0", "Import")).toContain(name);
    }
    for (const format of exportFormats) {
      expect(groupText("1.0.0", "Export")).toContain(format.name.replace(" (PDF)", ""));
    }
  });
});
