// Checks that the design preview is in no published build (DR-08.6). A build of the app offers no
// sample diagram and has none of `apps/web/src/lib/features/design-preview/` in its output, whatever
// its channel, unless PUBLIC_DESIGN_PREVIEW is "true" (apps/web/src/lib/design-preview-setting.ts).
// Its test builds the app each way, so CI checks it on every pull request.
//
//     bun scripts/design-preview-flag.ts   # builds apps/web each way, then checks
//
// The workflows also look at what they publish, without a build of their own: the site's apps, the
// app that the release binaries embed, and through `designPreviewInBinary` the image
// (scripts/ci/docker-image-checks.ts) and each binary (scripts/release/smoke-test-binary.ts).
//
//     bun scripts/design-preview-flag.ts --site website/out
//     bun scripts/design-preview-flag.ts --server-app apps/web/build
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { parseArgs } from "node:util";

/** Where the design preview's code lives, as the build's client manifest names its modules. */
export const designPreviewFolder = "src/lib/features/design-preview/";

/**
 * Text that only the design preview's sample diagrams carry: comments from their schemas. Its test
 * checks that each one is still in their source. The samples' ids and names are no such text, since
 * the start page's templates have the same ones (TP-01).
 */
export const designPreviewMarkers = [
  "People who can sign in and order",
  "Readers, authors and editors",
];

/**
 * Text that only a server has, and the file it is written in: the assistant's settings, its panel and
 * what opens that (AI-01), a person's own AI key (AI-13), the same of the Proposals panel (PR-02), the photo
 * on the account page (AC-07), following a person (RT-08) and drawing together (RT-09). A static build
 * without the preview has none of it (AI-01.4); what is marked `isInStaticPreview` is in the preview of a
 * static build too.
 */
export const serverTexts = [
  {
    text: "data-following-frame",
    source: "src/lib/features/presence/following-frame.svelte",
    isInStaticPreview: true,
  },
  {
    text: "There are too many drawings to share.",
    source: "src/lib/features/canvas-ui/presentation/drawing-sharing-messages.ts",
    isInStaticPreview: true,
  },
  {
    text: "Shown beside your name to people who are signed in here.",
    source: "src/lib/i18n/profile-photo-messages.ts",
    isInStaticPreview: true,
  },
  {
    text: "The AI provider that answers questions about a diagram",
    source: "src/lib/i18n/assistant-settings-messages.ts",
    isInStaticPreview: true,
  },
  {
    text: "Ask the assistant with a key that you pay for yourself.",
    source: "src/lib/i18n/own-ai-key-messages.ts",
    isInStaticPreview: false,
  },
  {
    text: "Ask a question, or say what to add or change.",
    source: "src/lib/i18n/assistant-messages.ts",
    isInStaticPreview: false,
  },
  {
    text: "Loading the assistant...",
    source: "src/lib/i18n/assistant-command-messages.ts",
    isInStaticPreview: false,
  },
  {
    text: "Changes that a program proposes through the API or MCP are listed here.",
    source: "src/lib/i18n/proposal-messages.ts",
    isInStaticPreview: false,
  },
  {
    text: "The proposals could not be loaded.",
    source: "src/lib/i18n/proposal-command-messages.ts",
    isInStaticPreview: false,
  },
];

/**
 * An entry of the list of samples in a built file, whatever quotes the build writes: the database
 * comes right after the name, where a template has its line.
 */
const sampleListEntry = /id:.online-shop.,name:.Online shop.,dialect:/;

/** The app builds the check makes, by the build settings that differ from a default build. */
export const flagBuilds: { name: string; settings: Record<string, string>; hasPreview: boolean }[] =
  [
    {
      name: "PUBLIC_DESIGN_PREVIEW=true",
      settings: { PUBLIC_DESIGN_PREVIEW: "true" },
      hasPreview: true,
    },
    {
      name: "the stable channel with PUBLIC_DESIGN_PREVIEW=true",
      settings: { PUBLIC_APP_CHANNEL: "stable", PUBLIC_DESIGN_PREVIEW: "true" },
      hasPreview: false,
    },
    {
      name: "the beta channel",
      settings: { PUBLIC_APP_CHANNEL: "beta" },
      hasPreview: false,
    },
    {
      name: "PUBLIC_APP_MODE=server",
      settings: { PUBLIC_APP_MODE: "server" },
      hasPreview: false,
    },
    // Last, so the app's build folder ends up as a normal build.
    { name: "neither the channel nor the flag set", settings: {}, hasPreview: false },
  ];

const appFolder = join(import.meta.dir, "..", "apps", "web");

function filesIn(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/**
 * What a built app has of the design preview, and a static one of a server's page, sorted so the list never depends on the order the
 * file system lists files in; empty when the preview was left out. A published app has no client
 * manifest beside it (null), so there its files alone are read.
 */
export function designPreviewTraces(
  buildFolder: string,
  clientManifestPath: string | null,
  isServerBuild = false,
): string[] {
  const traces: string[] = [];
  const markers = isServerBuild
    ? designPreviewMarkers
    : [...designPreviewMarkers, ...serverTexts.map(({ text }) => text)];
  for (const file of filesIn(buildFolder)) {
    const builtPath = relative(buildFolder, file);
    if (/design-preview|preview-editor/.test(builtPath)) {
      traces.push(`${builtPath}: a design preview file`);
    }
    const text = readFileSync(file, "utf8");
    for (const marker of markers) {
      if (text.includes(marker)) {
        traces.push(`${builtPath}: has "${marker}"`);
      }
    }
    if (sampleListEntry.test(text)) {
      traces.push(`${builtPath}: has the list of samples`);
    }
  }
  const clientManifest =
    clientManifestPath === null
      ? {}
      : (JSON.parse(readFileSync(clientManifestPath, "utf8")) as Record<string, { src?: string }>);
  for (const [key, chunk] of Object.entries(clientManifest)) {
    const source = chunk.src ?? key;
    if (source.includes(designPreviewFolder)) {
      traces.push(`client manifest: ${source}`);
    }
  }
  return traces.sort();
}

/** The apps of a built site: `app/`, and `next/app/` once there is a stable release (WS-04). */
export function siteAppFolders(siteFolder: string): string[] {
  const betaAppFolder = join(siteFolder, "next", "app");
  return [
    join(siteFolder, "app"),
    ...(existsSync(join(siteFolder, "next")) ? [betaAppFolder] : []),
  ];
}

/** What a published app has of the design preview, each line with its folder. */
export function publishedAppTraces(appFolder: string, isServerBuild: boolean): string[] {
  if (!existsSync(join(appFolder, "index.html"))) {
    throw new Error(`${appFolder} has no built app (index.html)`);
  }
  return designPreviewTraces(appFolder, null, isServerBuild).map(
    (trace) => `${appFolder}: ${trace}`,
  );
}

/** A path that every build of the app has in its files, which a binary with the app then has too. */
const appFilePath = "_app/immutable/";

/**
 * What a server's binary has of the design preview. The app's files are in it as they are
 * (rust-embed without compression), so their text is found in its bytes; a binary in which no file
 * of the app is found fails, since this check would then see nothing.
 */
export function designPreviewInBinary(binary: Uint8Array): string[] {
  const text = Buffer.from(binary.buffer, binary.byteOffset, binary.byteLength).toString("latin1");
  if (!text.includes(appFilePath)) {
    throw new Error(`The binary has no file of the app that can be read (${appFilePath})`);
  }
  const traces = designPreviewMarkers
    .filter((marker) => text.includes(marker))
    .map((marker) => `has "${marker}"`);
  return sampleListEntry.test(text) ? [...traces, "has the list of samples"] : traces;
}

/**
 * Builds the app with these settings on top of a default build (the mode, the channel and the flag
 * unset) and returns what it has of the design preview.
 */
export function buildAppAndFindDesignPreview(settings: Record<string, string>): string[] {
  const environment = { ...process.env };
  delete environment.PUBLIC_APP_CHANNEL;
  delete environment.PUBLIC_DESIGN_PREVIEW;
  delete environment.PUBLIC_APP_MODE;
  // Only the build's warnings and errors: its list of written files would fill the test log.
  execFileSync("bun", ["run", "build"], {
    cwd: appFolder,
    stdio: ["ignore", "ignore", "inherit"],
    env: { ...environment, ...settings },
  });
  const clientManifestPath = join(appFolder, ".svelte-kit/output/client/.vite/manifest.json");
  if (!existsSync(clientManifestPath)) {
    throw new Error(`The build wrote no client manifest at ${clientManifestPath}`);
  }
  const isServerBuild = settings.PUBLIC_APP_MODE === "server";
  return designPreviewTraces(join(appFolder, "build"), clientManifestPath, isServerBuild);
}

/** Builds the app each way and says what is wrong; true when nothing is. */
function checkFlagBuilds(): boolean {
  let hasProblem = false;
  for (const build of flagBuilds) {
    const traces = buildAppAndFindDesignPreview(build.settings);
    if (build.hasPreview && traces.length === 0) {
      console.error(`${build.name}: the design preview is missing`);
      hasProblem = true;
    } else if (!build.hasPreview && traces.length > 0) {
      console.error(`${build.name}: the design preview is still there:\n  ${traces.join("\n  ")}`);
      hasProblem = true;
    } else {
      console.log(`${build.name}: ${build.hasPreview ? "has" : "leaves out"} the design preview`);
    }
  }
  return !hasProblem;
}

/** Looks at apps that are built already; true when none has the preview. */
function checkPublishedApps(appFolders: string[], isServerBuild: boolean): boolean {
  const traces = appFolders.flatMap((appFolder) => publishedAppTraces(appFolder, isServerBuild));
  if (traces.length > 0) {
    console.error(`The design preview is in what is published:\n  ${traces.join("\n  ")}`);
    return false;
  }
  console.log(`No design preview in ${appFolders.join(" and ")}`);
  return true;
}

if (import.meta.main) {
  const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { site: { type: "string" }, "server-app": { type: "string" } },
  });
  const serverAppFolder = values["server-app"];
  let isRight: boolean;
  if (values.site !== undefined) {
    isRight = checkPublishedApps(siteAppFolders(values.site), false);
  } else if (serverAppFolder !== undefined) {
    isRight = checkPublishedApps([serverAppFolder], true);
  } else {
    isRight = checkFlagBuilds();
  }
  process.exit(isRight ? 0 : 1);
}
