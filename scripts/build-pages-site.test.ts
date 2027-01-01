import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  buildPagesSite,
  pagesBuildSteps,
  type RunBuildStep,
  type SiteBuilders,
} from "./build-pages-site";
import { normalizeBasePath, siteVersionsFrom } from "./site-versions";

describe("build-pages-site", () => {
  test("base paths lose their trailing slash and the root is empty", () => {
    expect(normalizeBasePath("/dbtablesketch/")).toBe("/dbtablesketch");
    expect(normalizeBasePath("/dbtablesketch")).toBe("/dbtablesketch");
    expect(normalizeBasePath("/")).toBe("");
    expect(normalizeBasePath("")).toBe("");
    expect(() => normalizeBasePath("dbtablesketch")).toThrow('must start with "/"');
  });

  test("the website builds at the base path and the static mode app under /app", () => {
    expect(pagesBuildSteps("/dbtablesketch", "beta")).toEqual([
      { folder: "website", environment: { NEXT_PUBLIC_BASE_PATH: "/dbtablesketch" } },
      {
        folder: "apps/web",
        environment: {
          PUBLIC_BASE_PATH: "/dbtablesketch/app",
          PUBLIC_APP_MODE: "static",
          PUBLIC_APP_CHANNEL: "beta",
        },
      },
    ]);
  });

  test("WS-11.1 the website and the app get the same IDs, each under its own names", () => {
    const googleIds = { containerId: "GTM-FIXTURE", measurementId: "G-FIXTURE" };
    const [websiteStep, appStep] = pagesBuildSteps("", "beta", {}, googleIds);
    expect(websiteStep!.environment).toEqual({
      NEXT_PUBLIC_BASE_PATH: "",
      NEXT_PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE",
      NEXT_PUBLIC_GOOGLE_ANALYTICS_ID: "G-FIXTURE",
    });
    expect(appStep!.environment).toMatchObject({
      PUBLIC_GOOGLE_TAG_MANAGER_ID: "GTM-FIXTURE",
      PUBLIC_GOOGLE_ANALYTICS_ID: "G-FIXTURE",
    });
  });
});

describe("the versions in one folder", () => {
  let repositoryFolder = "";

  function git(...gitArguments: string[]): void {
    const identity = ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.com"];
    const result = spawnSync("git", [...identity, ...gitArguments], {
      cwd: repositoryFolder,
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(result.stderr);
    }
  }

  function commitChangelog(text: string): void {
    writeFileSync(join(repositoryFolder, "CHANGELOG.md"), text);
    git("add", "CHANGELOG.md");
    git("commit", "--quiet", "--no-gpg-sign", "-m", text);
  }

  /** Writes what a real build would: a page that says where its content and its app come from. */
  const runFixtureStep: RunBuildStep = (repositoryRoot, step) => {
    const isWebsite = step.folder === "website";
    const contentRoot = step.environment.SITE_CONTENT_ROOT ?? repositoryRoot;
    const outputFolder = join(repositoryRoot, step.folder, isWebsite ? "out" : "build");
    rmSync(outputFolder, { recursive: true, force: true });
    mkdirSync(outputFolder, { recursive: true });
    writeFileSync(
      join(outputFolder, "index.html"),
      [
        readFileSync(join(contentRoot, "CHANGELOG.md"), "utf8"),
        step.environment.NEXT_PUBLIC_BASE_PATH ?? step.environment.PUBLIC_BASE_PATH,
        step.environment.PUBLIC_APP_CHANNEL ?? "website",
      ].join(" "),
    );
  };

  const fixtureBuilders: SiteBuilders = {
    runStep: runFixtureStep,
    buildTaggedApp: (checkoutFolder, environment) => {
      runFixtureStep(checkoutFolder, { folder: "apps/web", environment });
      return join(checkoutFolder, "apps/web", "build");
    },
  };

  function builtPages(siteFolder: string): Record<string, string> {
    return Object.fromEntries(
      readdirSync(siteFolder, { recursive: true, encoding: "utf8" })
        .filter((path) => path.endsWith(".html"))
        .sort()
        .map((path) => [path, readFileSync(join(siteFolder, path), "utf8")]),
    );
  }

  beforeEach(() => {
    repositoryFolder = mkdtempSync(join(tmpdir(), "build-pages-site-test-"));
    git("init", "--quiet");
    commitChangelog("stable");
    git("tag", "--no-sign", "v1.0.0");
    commitChangelog("newer");
  });

  afterEach(() => {
    rmSync(repositoryFolder, { recursive: true, force: true });
  });

  test("WS-04.1 without a stable tag the site is the checkout's website and app alone", () => {
    const versions = siteVersionsFrom(["v1.0.0-beta.1"], "dev");
    const siteFolder = buildPagesSite(repositoryFolder, "/base", versions, fixtureBuilders);
    expect(siteFolder).toBe(join(repositoryFolder, "website", "out"));
    expect(builtPages(siteFolder)).toEqual({
      "app/index.html": "newer /base/app dev",
      "index.html": "newer /base website",
    });
  });

  test("WS-04.1 a stable tag is at the root and the checkout under /next/", () => {
    const versions = siteVersionsFrom(["v1.0.0", "v1.1.0-beta.1"], "dev");
    const siteFolder = buildPagesSite(repositoryFolder, "/base", versions, fixtureBuilders);
    expect(builtPages(siteFolder)).toEqual({
      "app/index.html": "stable /base/app stable",
      "index.html": "stable /base website",
      "next/app/index.html": "newer /base/next/app beta",
      "next/index.html": "newer /base/next website",
    });
    expect(readdirSync(join(repositoryFolder, "website"))).toEqual(["out"]);
  });

  test("WS-04.1 each version's website knows its channel, its tag and the other's docs pages", () => {
    const addDocsPage = (name: string): void => {
      const wikiFolder = join(repositoryFolder, "docs", "wiki");
      mkdirSync(wikiFolder, { recursive: true });
      writeFileSync(join(wikiFolder, `${name}.md`), name);
      git("add", "docs");
      git("commit", "--quiet", "--no-gpg-sign", "-m", name);
    };
    addDocsPage("index");
    git("tag", "--no-sign", "v1.1.0");
    addDocsPage("newer");
    const websiteSettings: Record<string, string>[] = [];
    const recordingBuilders: SiteBuilders = {
      ...fixtureBuilders,
      runStep: (repositoryRoot, step) => {
        if (step.folder === "website") {
          websiteSettings.push(step.environment);
        }
        fixtureBuilders.runStep(repositoryRoot, step);
      },
    };
    const versions = siteVersionsFrom(["v1.1.0"], "dev");
    buildPagesSite(repositoryFolder, "/base", versions, recordingBuilders);
    expect(websiteSettings).toEqual([
      {
        NEXT_PUBLIC_BASE_PATH: "/base/next",
        SITE_CHANNEL: "beta",
        SITE_OTHER_DOCS_PAGES: "/docs/",
      },
      {
        NEXT_PUBLIC_BASE_PATH: "/base",
        SITE_CHANNEL: "stable",
        SITE_OTHER_DOCS_PAGES: "/docs/ /docs/newer/",
        SITE_CONTENT_ROOT: expect.any(String),
        SITE_CONTENT_TAG: "v1.1.0",
      },
    ]);
  });

  test("WS-04.1 the website builds with today's code, and only the app in the tag's checkout", () => {
    const stepFolders: string[] = [];
    const versions = siteVersionsFrom(["v1.0.0"], "dev");
    buildPagesSite(repositoryFolder, "", versions, {
      runStep: (repositoryRoot, step) => {
        expect(repositoryRoot).toBe(repositoryFolder);
        stepFolders.push(`today ${step.folder}`);
        fixtureBuilders.runStep(repositoryRoot, step);
      },
      buildTaggedApp: (checkoutFolder, environment) => {
        expect(checkoutFolder).not.toBe(repositoryFolder);
        stepFolders.push("tag apps/web");
        return fixtureBuilders.buildTaggedApp(checkoutFolder, environment);
      },
    });
    expect(stepFolders).toEqual([
      "today website",
      "today apps/web",
      "today website",
      "tag apps/web",
    ]);
  });

  test("WS-04.1 a tag that cannot be built fails the build and is named", () => {
    const versions = siteVersionsFrom(["v1.0.0"], "dev");
    expect(() =>
      buildPagesSite(repositoryFolder, "", versions, {
        ...fixtureBuilders,
        buildTaggedApp: () => {
          throw new Error("the build failed");
        },
      }),
    ).toThrow("v1.0.0");
    expect(existsSync(join(repositoryFolder, "website", "out-versions"))).toBe(false);
  });
});
