// The workflow that runs the app's browser tests on Windows and macOS, and its report (DR-08.8).
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { specsOfChromiumAlone } from "../../apps/web/tests/other-browsers";
import { platformOfFolder, platformReportText, testsInReport } from "./platform-report";

type Job = {
  name?: string;
  "runs-on"?: string;
  strategy?: {
    matrix?: { system?: string[]; suite?: string[]; include?: { system: string; suite: string }[] };
  };
  steps?: { run?: string; env?: Record<string, string> }[];
};

const repositoryFolder = join(import.meta.dir, "..", "..");
const platformsWorkflow = Bun.YAML.parse(
  readFileSync(join(repositoryFolder, ".github", "workflows", "platforms.yml"), "utf8"),
) as { on: Record<string, unknown>; jobs: Record<string, Job> };

describe("platforms.yml", () => {
  test("DR-08.8 it is started by hand and never by a pull request", () => {
    expect(platformsWorkflow.on).toHaveProperty("workflow_dispatch");
    expect(platformsWorkflow.on).not.toHaveProperty("pull_request");
  });

  test("DR-08.8 every test of the app runs on Windows and macOS, in Firefox and WebKit, and those of files in Edge", () => {
    const { app } = platformsWorkflow.jobs;
    const matrix = app?.strategy?.matrix;
    expect(app?.["runs-on"]).toContain("format('{0}-latest', matrix.system)");
    expect(matrix?.system).toEqual(["windows", "macos"]);
    expect(matrix?.suite).toEqual(["app"]);
    expect(matrix?.include?.map(({ system, suite }) => `${system} ${suite}`)).toEqual([
      "windows edge",
      "windows installed-app",
      "macos installed-app",
      ...Array<string>(3).fill("linux firefox"),
      "linux installed-app-firefox",
      ...Array<string>(4).fill("macos webkit"),
      "macos installed-app-webkit",
    ]);
    const testStep = app?.steps?.find((step) => step.run?.includes("playwright test"));
    expect(testStep?.env?.E2E_IS_BUILT).toBe("true");
    expect(platformsWorkflow.jobs.passed?.name).toBe("platforms passed");
  });
});

describe("the specs of Chromium alone", () => {
  const specFolder = join(repositoryFolder, "apps", "web", "tests", "e2e");

  test("DR-08.8 they are exactly those that start the browser with its tools for agents", () => {
    const specsWithTools = readdirSync(specFolder)
      .filter((fileName) => fileName.endsWith(".spec.ts"))
      .filter((fileName) =>
        readFileSync(join(specFolder, fileName), "utf8").includes(
          "launchOptions: browserWithTools",
        ),
      )
      .map((fileName) => fileName.replace(/\.spec\.ts$/, ""));
    expect(specsOfChromiumAlone.flatMap(({ specNames }) => specNames).sort()).toEqual(
      specsWithTools.sort(),
    );
  });
});

describe("the report", () => {
  const xml = `<testsuites><testsuite name="canvas.spec.ts">
<testcase name="a &gt; b" classname="canvas.spec.ts" time="1"></testcase>
<testcase name="zooms" classname="canvas.spec.ts" time="2"><failure message="no"/></testcase>
<testcase name="links" classname="saving.spec.ts" time="0"><skipped></skipped></testcase>
</testsuite></testsuites>`;

  test("DR-08.8 it reads which tests passed, failed and were skipped", () => {
    expect(testsInReport(xml)).toEqual([
      { name: "a > b", specFile: "canvas.spec.ts", outcome: "passed" },
      { name: "zooms", specFile: "canvas.spec.ts", outcome: "failed" },
      { name: "links", specFile: "saving.spec.ts", outcome: "skipped" },
    ]);
  });

  test("DR-08.8 it adds up the shards of a system and names what did not pass", () => {
    const tests = testsInReport(xml);
    const text = platformReportText([
      { platform: platformOfFolder("junit-windows-app-0"), tests },
      { platform: platformOfFolder("junit-windows-app-1"), tests },
      { platform: platformOfFolder("junit-macos-installed-app-10"), tests: tests.slice(0, 1) },
    ]);
    expect(text).toContain("| macos, installed-app | 1 | 0 | 0 |\n| windows, app | 2 | 2 | 2 |");
    expect(text).toContain("### windows, app: failed\n\n- canvas.spec.ts: zooms");
    expect(text).toContain("### windows, app: skipped\n\n- saving.spec.ts: links");
    expect(text).not.toContain("### macos");
  });

  test("DR-08.8 it says so when no system sent a report", () => {
    expect(platformReportText([])).toBe("No system has sent a report.");
  });
});
