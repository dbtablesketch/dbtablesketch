// The icons of the installed app (PG-18.1). A file without imports: the repository's own scripts, which
// have neither the app's build constants nor its TypeScript settings, read it too.

/** The icons' folder, at the root of the build. */
export const webAppIconsFolder = "web-app-icons";

/** The icons `scripts/draw-web-app-icons.ts` draws: a maskable one may be cut to any shape. */
export const webAppIcons = [
  { fileName: "icon-192.png", pixels: 192, purpose: "any" },
  { fileName: "icon-512.png", pixels: 512, purpose: "any" },
  { fileName: "icon-maskable-512.png", pixels: 512, purpose: "maskable" },
] as const;
