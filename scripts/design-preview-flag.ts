// Checks what the design preview's build flag does to the app's bundle (apps/web/vite.config.ts):
// a build with PUBLIC_APP_CHANNEL=stable, or with PUBLIC_DESIGN_PREVIEW=false, offers no sample
// diagram and has none of `apps/web/src/lib/features/design-preview/` in its output, and a
// default build still has the preview. Its test builds the app each way, so CI checks it on every
// pull request.
//
//     bun scripts/design-preview-flag.ts   # builds apps/web each way, then checks
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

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
    { name: "the stable channel", settings: { PUBLIC_APP_CHANNEL: "stable" }, hasPreview: false },
    {
      name: "the stable channel with PUBLIC_DESIGN_PREVIEW=true",
      settings: { PUBLIC_APP_CHANNEL: "stable", PUBLIC_DESIGN_PREVIEW: "true" },
      hasPreview: false,
    },
    {
      name: "PUBLIC_DESIGN_PREVIEW=false",
      settings: { PUBLIC_DESIGN_PREVIEW: "false" },
      hasPreview: false,
    },
    {
      name: "PUBLIC_APP_MODE=server and PUBLIC_DESIGN_PREVIEW=false",
      settings: { PUBLIC_APP_MODE: "server", PUBLIC_DESIGN_PREVIEW: "false" },
      hasPreview: false,
    },
    // Last, so the app's build folder ends up as a normal build.
    { name: "neither the channel nor the flag set", settings: {}, hasPreview: true },
  ];

const appFolder = join(import.meta.dir, "..", "apps", "web");

function filesIn(folder: string): string[] {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/**
 * What a built app has of the design preview, and a static one of a server's page, sorted so the list never depends on the order the
 * file system lists files in; empty when the preview was left out.
 */
export function designPreviewTraces(
  buildFolder: string,
  clientManifestPath: string,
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
  const clientManifest = JSON.parse(readFileSync(clientManifestPath, "utf8")) as Record<
    string,
    { src?: string }
  >;
  for (const [key, chunk] of Object.entries(clientManifest)) {
    const source = chunk.src ?? key;
    if (source.includes(designPreviewFolder)) {
      traces.push(`client manifest: ${source}`);
    }
  }
  return traces.sort();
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

if (import.meta.main) {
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
  if (hasProblem) {
    process.exit(1);
  }
}
