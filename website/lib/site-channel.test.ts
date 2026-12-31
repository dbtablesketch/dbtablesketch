import { afterEach, describe, expect, test } from "bun:test";

import { repositoryFileLink } from "../components/mdx";
import { otherDocsPages, siteChannel } from "./site-channel";

const settingNames = ["SITE_CHANNEL", "SITE_OTHER_DOCS_PAGES", "SITE_CONTENT_TAG"] as const;

describe("the settings of a version's build", () => {
  const valuesBefore = settingNames.map((name) => [name, process.env[name]] as const);

  afterEach(() => {
    for (const [name, value] of valuesBefore) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  });

  test("WS-04.1 without the settings the site has one version and links files at develop", () => {
    for (const name of settingNames) {
      delete process.env[name];
    }
    expect(siteChannel()).toBeNull();
    expect(otherDocsPages()).toEqual([]);
    expect(repositoryFileLink("../../LICENSE")).toEndWith("/blob/develop/LICENSE");
  });

  test("WS-04.1 the stable docs link files as their release has them", () => {
    process.env.SITE_CONTENT_TAG = "v1.0.0";
    expect(repositoryFileLink("../../../NOTICE")).toEndWith("/blob/v1.0.0/NOTICE");
  });

  test("WS-04.1 a version's channel and the other's pages are read, and no other channel", () => {
    process.env.SITE_CHANNEL = "beta";
    process.env.SITE_OTHER_DOCS_PAGES = "/docs/ /docs/editor/canvas/";
    expect(siteChannel()).toBe("beta");
    expect(otherDocsPages()).toEqual(["/docs/", "/docs/editor/canvas/"]);
    process.env.SITE_CHANNEL = "nightly";
    expect(() => siteChannel()).toThrow("nightly");
  });
});
