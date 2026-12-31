// A repository with a stable release and a newer `develop` (WS-04), for the tests of the site's two
// versions: a clone of this one in a temporary folder, with a tag of its own and one commit after
// it. Nothing is tagged or committed in this repository. The versions are those of the releases in
// `releases/stable-with-newer-beta.json`.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { withVersion } from "../../../scripts/version";
import { addReferenceFiles, serverReferenceText } from "./release-with-reference-files";
import type { ReleasesFixture } from "../fetch-shown-release";
import { betaOnlyDocsPage, betaOnlyTemplate, betaVersion, stableVersion } from "./versioned-site";

function git(repositoryFolder: string, ...gitArguments: string[]): string {
  const settings = ["user.name=Fixture", "user.email=fixture@example.com", "advice.detachedHead="];
  return execFileSync("git", [...settings.flatMap((setting) => ["-c", setting]), ...gitArguments], {
    cwd: repositoryFolder,
    encoding: "utf8",
  });
}

/** Changes a file, and fails when the change finds nothing to change in it. */
function changeFile(filePath: string, change: (text: string) => string): void {
  const text = readFileSync(filePath, "utf8");
  const changedText = change(text);
  if (changedText === text) {
    throw new Error(`The fixture changed nothing in ${filePath}`);
  }
  writeFileSync(filePath, changedText);
}

function commitVersion(repositoryFolder: string, version: string): void {
  const packagePath = "apps/web/package.json";
  changeFile(join(repositoryFolder, packagePath), (content) => {
    const [packageFile] = withVersion([{ path: packagePath, content }], [], version);
    return packageFile?.content ?? content;
  });
  git(repositoryFolder, "add", "--all");
  git(repositoryFolder, "commit", "--quiet", "--no-gpg-sign", "-m", `Version ${version}`);
}

/** A template on the app's start page: the Blog's diagram and drawing under a name of its own. */
function addTemplate(repositoryFolder: string): void {
  const templatesFolder = join(
    repositoryFolder,
    "apps",
    "web",
    "src",
    "lib",
    "features",
    "templates",
  );
  changeFile(join(templatesFolder, "diagram-templates.ts"), (text) =>
    text.replace(
      /\];\s*$/,
      `  {
    id: "${betaOnlyTemplate.id}",
    name: "${betaOnlyTemplate.name}",
    summary: "Only in the beta.",
    dialect: "postgresql",
    tableCount: 9,
    loadDocument: async () => (await import("./files/blog.dbts.json?raw")).default,
  },
];
`,
    ),
  );
  changeFile(join(templatesFolder, "template-drawings.json"), (text) => {
    const drawings = JSON.parse(text) as Record<string, unknown>;
    return JSON.stringify({ ...drawings, [betaOnlyTemplate.id]: drawings.blog });
  });
}

function addDocsPage(repositoryFolder: string): void {
  const editorFolder = join(repositoryFolder, "docs", "wiki", "editor");
  writeFileSync(
    join(editorFolder, `${betaOnlyDocsPage.name}.md`),
    `---\ntitle: ${betaOnlyDocsPage.title}\ndescription: A page of the next release.\n---\n\n${betaOnlyDocsPage.text}\n`,
  );
  changeFile(join(editorFolder, "meta.json"), (text) => {
    const meta = JSON.parse(text) as { pages: string[] };
    return JSON.stringify({ ...meta, pages: [...meta.pages, betaOnlyDocsPage.name] });
  });
}

/**
 * Clones the commit this repository is at into `repositoryFolder`, tags it as the stable release and
 * adds a commit with a template and a docs page. What is not committed here is not in it.
 */
export function makeVersionedRepository(repositoryRoot: string, repositoryFolder: string): void {
  const commit = git(repositoryRoot, "rev-parse", "HEAD").trim();
  git(repositoryRoot, "clone", "--quiet", "--no-tags", "--no-checkout", ".", repositoryFolder);
  git(repositoryFolder, "checkout", "--quiet", "--detach", commit);
  commitVersion(repositoryFolder, stableVersion);
  git(repositoryFolder, "tag", "--no-sign", `v${stableVersion}`);
  addTemplate(repositoryFolder);
  addDocsPage(repositoryFolder);
  commitVersion(repositoryFolder, betaVersion);
}

/** The releases of that repository. Both have the descriptions of the API and the tools. */
export function versionedReleases(): ReleasesFixture {
  const fixturePath = join(import.meta.dir, "releases", "stable-with-newer-beta.json");
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as ReleasesFixture;
  for (const version of [stableVersion, betaVersion]) {
    addReferenceFiles(fixture, `v${version}`, {
      "openapi-v1.json": serverReferenceText("openapi-v1.json"),
      "mcp-tools.json": serverReferenceText("mcp-tools.json"),
    });
  }
  return fixture;
}
