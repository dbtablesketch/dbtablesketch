// Everything that may be counted (WS-11.4). A name that is not here is never sent, so a new page or
// action is a new line here, written by us and never made from what a person typed.

/** The published site. Addresses are made from it and a fixed path, never read from the page. */
export const usageSiteOrigin = "https://dbtablesketch.com";

/**
 * Everything the container may read from the page's data, and all that is ever put there beside
 * the name of the event and Google's own start and consent. Its variables have the same names
 * (website/analytics/tag-manager-container.json).
 */
export const handedOverNames = [
  "measurement_id",
  "page_name",
  "page_address",
  "page_referrer",
  "action_name",
  "action_kind",
  "site_version",
] as const;

export type HandedOverName = (typeof handedOverNames)[number];

/** The two events that the container's triggers wait for. */
export const handedOverEvents = ["page_counted", "action_counted"] as const;

export type HandedOverEvent = (typeof handedOverEvents)[number];

/** Which of the site's two versions was used: the stable release, or the beta beside it (D13). */
export type SiteVersion = "stable" | "beta";

/** From the channel of a build. Every build but a stable release's comes from `develop`. */
export function siteVersionOf(buildChannel: string | null): SiteVersion {
  return buildChannel === "stable" ? "stable" : "beta";
}

/** The pages and tools, each with the address it is counted under. */
export const pageNames = {
  home: "/",
  docs: "/docs/",
  download: "/download/",
  changelog: "/changelog/",
  "older changelog": "/changelog/older/",
  "api reference": "/api/",
  "mcp reference": "/mcp/",
  sponsor: "/sponsor/",
  privacy: "/privacy/",
  "sql to er diagram": "/sql-to-er-diagram/",
  "dbml editor": "/dbml-editor/",
  "postgresql er diagram": "/postgresql-er-diagram/",
  "mysql er diagram": "/mysql-er-diagram/",
  "ai er diagram": "/ai-er-diagram/",
  "laravel migration generator": "/laravel-migration-generator/",
  examples: "/examples/",
  "example: online shop": "/examples/online-shop/",
  "example: blog": "/examples/blog/",
  "example: project tracker": "/examples/project-tracker/",
  "example: booking": "/examples/booking/",
  "example: school": "/examples/school/",
  "page not found": "/404/",
  "diagram list": "/app/",
  "diagram editor": "/app/d/",
  "diagram version": "/app/d/versions/",
  "diagram docs": "/app/d/docs/",
  tools: "/app/tools/",
  "tools: sql to diagram": "/app/tools/sql-to-diagram/",
  "tools: dbml to diagram": "/app/tools/dbml-to-diagram/",
  "tools: sql formatter": "/app/tools/sql-formatter/",
  "tools: ai prompts": "/app/tools/ai-prompts/",
  tour: "/app/tour/",
} as const;

/** A page below `/docs/`, by its path in our docs: `docs: editor/tables`. */
export type DocsPageName = `docs: ${string}`;

export type PageName = keyof typeof pageNames | DocsPageName;

const dialectKinds = ["mysql", "mariadb", "postgresql", "sqlserver", "sqlite"] as const;

/** The actions, each with the kinds it can have; an action with none is counted alone. */
export const actionNames = {
  "diagram created": dialectKinds,
  "template opened": ["online-shop", "blog", "project-tracker", "booking", "school"],
  "diagram imported": ["dbtablesketch", "sql", "dbml", "rails"],
  "diagram exported": [
    "mysql",
    "mariadb",
    "postgresql",
    "sqlServer",
    "sqlite",
    "webp",
    "png",
    "jpg",
    "svg",
    "pdf",
    "dbml",
    "json",
    "diagramHtml",
    "laravelMigrations",
    "laravelBlueprint",
    "adonisMigrations",
    "markdownForAi",
    "dataDictionaryPdf",
  ],
  "diagram saved": ["device", "browser", "download"],
  "shared link opened": ["ddl", "dbml", "gh", "patch", "snapshot"],
  "tour started": [],
  "tour finished": [],
  "app installed": [],
} as const;

export type ActionName = keyof typeof actionNames;

/** The kinds of an action; `never` for one that has none. */
export type KindOfAction<Name extends ActionName> = (typeof actionNames)[Name][number];

/** The name of a docs page, from its path below `/docs/` without slashes around it. */
export function docsPageName(docsPath: string): PageName {
  return docsPath === "" ? "docs" : `docs: ${docsPath}`;
}
