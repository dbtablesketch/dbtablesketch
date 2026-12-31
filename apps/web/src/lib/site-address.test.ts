import { describe, expect, test } from "vitest";

import { siteAddressFor, staticAppAddressFor } from "./site-address.ts";

const publishedSite = "https://shibbir.me/dbtablesketch/";

describe("siteAddressFor", () => {
  const server = { mode: "server", basePath: "", origin: "https://diagrams.example" } as const;

  test.each(["0.5.0", "1.0.0", "1.0.1", "1.2.0", "2.0.0"])(
    "WS-04.3 a server with the stable release %s has the site's root",
    (version) => {
      expect(siteAddressFor({ ...server, version, channel: "stable" })).toBe(publishedSite);
    },
  );

  test.each(["0.1.0-beta.3", "0.5.0-beta.1", "0.10.2-beta.1", "1.0.0-beta.1", "1.0.0-beta.12"])(
    "WS-04.3 a server with %s, a beta up to 1.0.0, has the site's root",
    (version) => {
      expect(siteAddressFor({ ...server, version, channel: "beta" })).toBe(publishedSite);
    },
  );

  test.each(["1.0.1-beta.1", "1.1.0-beta.1", "1.10.0-beta.2", "2.0.0-beta.1", "10.0.0-beta.1"])(
    "WS-04.3 a server with %s, a beta after 1.0.0, has /next/",
    (version) => {
      expect(siteAddressFor({ ...server, version, channel: "beta" })).toBe(`${publishedSite}next/`);
    },
  );

  test("WS-04.3 a development build has the site its version's beta would have", () => {
    expect(siteAddressFor({ ...server, version: "1.0.0", channel: "dev" })).toBe(publishedSite);
    expect(siteAddressFor({ ...server, version: "1.1.0-beta.1", channel: "dev" })).toBe(
      `${publishedSite}next/`,
    );
  });

  test("WS-04.3 a static app has the site it is on, whatever its version", () => {
    const origin = "https://pages.example";
    for (const version of ["0.5.0-beta.1", "1.0.0", "1.1.0-beta.1"]) {
      const build = { version, channel: "beta", mode: "static", origin } as const;
      expect(siteAddressFor({ ...build, basePath: "/dbtablesketch/app" })).toBe(
        `${origin}/dbtablesketch/`,
      );
      expect(siteAddressFor({ ...build, basePath: "/dbtablesketch/next/app" })).toBe(
        `${origin}/dbtablesketch/next/`,
      );
      expect(siteAddressFor({ ...build, basePath: "/app" })).toBe(`${origin}/`);
    }
  });

  test("WS-04.3 a static app that is on no site has the published one", () => {
    const build = { mode: "static", origin: "http://localhost:5173", channel: "dev" } as const;
    expect(siteAddressFor({ ...build, version: "0.5.0", basePath: "" })).toBe(publishedSite);
    expect(siteAddressFor({ ...build, version: "0.5.0", basePath: "/diagrams" })).toBe(
      publishedSite,
    );
  });
});

describe("staticAppAddressFor", () => {
  const server = { mode: "server", basePath: "", origin: "https://diagrams.example" } as const;

  test.each([
    { version: "0.5.0-beta.3", channel: "beta", address: `${publishedSite}app/` },
    { version: "1.0.0-beta.1", channel: "beta", address: `${publishedSite}app/` },
    { version: "1.0.0", channel: "stable", address: `${publishedSite}app/` },
    { version: "1.0.1", channel: "stable", address: `${publishedSite}app/` },
    { version: "1.0.1-beta.1", channel: "beta", address: `${publishedSite}next/app/` },
    { version: "1.1.0-beta.1", channel: "beta", address: `${publishedSite}next/app/` },
  ])("EX-14.3 a server with $version names $address", ({ version, channel, address }) => {
    expect(staticAppAddressFor({ ...server, version, channel })).toBe(address);
  });

  test("EX-14.3 a static app names itself, whatever its version and wherever it is", () => {
    const origin = "https://pages.example";
    for (const version of ["0.5.0-beta.3", "1.0.0", "1.0.1-beta.1"]) {
      for (const basePath of ["", "/diagrams", "/dbtablesketch/app", "/dbtablesketch/next/app"]) {
        const build = { version, channel: "beta", mode: "static", origin, basePath } as const;
        expect(staticAppAddressFor(build)).toBe(`${origin}${basePath}/`);
      }
    }
  });
});
