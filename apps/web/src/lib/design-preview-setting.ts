// Whether the app has the design preview (`features/design-preview/`, the sample diagrams), which is
// for developers alone (DR-08.6). vite.config.ts asks this and fills in `__HAS_DESIGN_PREVIEW__`.

/** What runs Vite: `serve` is `bun run dev`, `build` is every build. */
export type ViteCommand = "serve" | "build";

/**
 * `bun run dev` always has the preview. A build has it only when PUBLIC_DESIGN_PREVIEW is "true",
 * which CI sets for the builds whose tests open it, so a build that nobody thought of never
 * publishes it. The stable channel has none even then.
 */
export function hasDesignPreview(
  viteCommand: ViteCommand,
  settings: Record<string, string | undefined>,
): boolean {
  if (viteCommand === "serve") {
    return true;
  }
  return settings.PUBLIC_DESIGN_PREVIEW === "true" && settings.PUBLIC_APP_CHANNEL !== "stable";
}
