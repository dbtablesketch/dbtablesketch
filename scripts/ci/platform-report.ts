// What failed and what was skipped on each system, in Markdown, from the JUnit reports of
// platforms.yml (DR-08.8). Each report is in a folder named after its artifact,
// `junit-<system>-<suite>-<number>`. It only reports: the gate decides.
//
//     bun scripts/ci/platform-report.ts <folder with the reports>
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";

type ReportedTest = { name: string; specFile: string; outcome: "passed" | "failed" | "skipped" };
export type PlatformReport = { platform: string; tests: ReportedTest[] };

function decodeXml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function attributeOf(attributes: string, name: string): string {
  return decodeXml(new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1] ?? "");
}

/** The tests of one of Playwright's JUnit reports. */
export function testsInReport(xml: string): ReportedTest[] {
  const testCases = xml.matchAll(
    /<testcase\b((?:[^>"]|"[^"]*")*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g,
  );
  return [...testCases].map(([, attributes = "", body = ""]) => ({
    name: attributeOf(attributes, "name"),
    specFile: attributeOf(attributes, "classname"),
    outcome: /<(failure|error)\b/.test(body)
      ? "failed"
      : /<skipped\b/.test(body)
        ? "skipped"
        : "passed",
  }));
}

/** `windows, edge` for a report in the folder `junit-windows-edge-4`. */
export function platformOfFolder(folderName: string): string {
  const [, system, suite] = /^junit-([a-z]+)-([a-z-]+)-\d+$/.exec(folderName) ?? [];
  return system === undefined || suite === undefined ? folderName : `${system}, ${suite}`;
}

/** The reports as Markdown: the counts of each system and suite, then the tests that did not pass. */
export function platformReportText(reports: PlatformReport[]): string {
  if (reports.length === 0) {
    return "No system has sent a report.";
  }
  const testsByPlatform = new Map<string, ReportedTest[]>();
  for (const { platform, tests } of reports) {
    testsByPlatform.set(platform, [...(testsByPlatform.get(platform) ?? []), ...tests]);
  }
  const platforms = [...testsByPlatform].sort(([first], [second]) => first.localeCompare(second));
  const withOutcome = (tests: ReportedTest[], outcome: ReportedTest["outcome"]) =>
    tests.filter((test) => test.outcome === outcome);
  const rows = platforms.map(([platform, tests]) => {
    const counts = (["passed", "failed", "skipped"] as const).map(
      (outcome) => withOutcome(tests, outcome).length,
    );
    return `| ${platform} | ${counts.join(" | ")} |`;
  });
  const lists = platforms.flatMap(([platform, tests]) =>
    (["failed", "skipped"] as const).flatMap((outcome) => {
      const named = withOutcome(tests, outcome);
      return named.length === 0
        ? []
        : [
            "",
            `### ${platform}: ${outcome}`,
            "",
            ...named.map(({ specFile, name }) => `- ${specFile}: ${name}`),
          ];
    }),
  );
  return [
    "| System and suite | Passed | Failed | Skipped |",
    "| --- | --- | --- | --- |",
    ...rows,
    ...lists,
  ].join("\n");
}

/** Every JUnit report under a folder, with the system and suite its own folder names. */
function readReports(folder: string): PlatformReport[] {
  if (!existsSync(folder)) {
    return [];
  }
  return readdirSync(folder, { recursive: true })
    .map((path) => join(folder, String(path)))
    .filter((path) => path.endsWith("-junit.xml"))
    .map((path) => ({
      platform: platformOfFolder(basename(dirname(path))),
      tests: testsInReport(readFileSync(path, "utf8")),
    }));
}

if (import.meta.main) {
  const [folder] = process.argv.slice(2);
  if (folder === undefined) {
    console.error("Usage: bun scripts/ci/platform-report.ts <folder with the reports>");
    process.exit(2);
  }
  console.log(platformReportText(readReports(folder)));
}
