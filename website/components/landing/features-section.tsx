import {
  ArrowRightIcon,
  FileJsonIcon,
  GaugeIcon,
  HardDriveIcon,
  HistoryIcon,
  KeyboardIcon,
  LinkIcon,
  type LucideIcon,
  MoonIcon,
  SunIcon,
  WrenchIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { SectionHeading } from "./section-heading";
import { type TableColor, TintedGrid, TintedIcon, tintStyle } from "./table-tint";

type FeatureCard = {
  id: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  /** A small static picture drawn from the site's own pieces; hidden from screen readers. */
  scene: () => ReactNode;
  /** Wide cards span two columns from tablet width up. */
  isWide?: boolean;
};

const versionNames = ["Current diagram", "Before the billing change", "First draft"];

const versionChanges: { tableName: string; sign: string; label: string; color: TableColor }[] = [
  { tableName: "invoices", sign: "+", label: "added", color: "green" },
  { tableName: "orders", sign: "~", label: "changed", color: "blue" },
  { tableName: "old_bills", sign: "-", label: "removed", color: "rose" },
];

/** The versions on a line of time, and what changed since the marked one. */
function VersionHistoryScene() {
  return (
    <div className="flex items-center gap-8">
      <div className="relative flex flex-col gap-4 text-[11px]">
        <span className="absolute top-2 bottom-2 left-[5px] w-0.5 bg-(--tint)/40" />
        {versionNames.map((versionName, index) => (
          <div key={versionName} className="relative flex items-center gap-2.5">
            <span
              className={cn(
                "size-3 rounded-full border-2 border-(--tint) bg-fd-background",
                index === 1 && "bg-(--tint) ring-4 ring-(--tint)/25",
              )}
            />
            <span
              className={cn(
                "text-fd-muted-foreground",
                index === 1 && "font-semibold text-fd-foreground",
              )}
            >
              {versionName}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        {versionChanges.map((change) => (
          <span
            key={change.tableName}
            className="flex w-44 items-center gap-2 rounded-lg border border-l-[3px] border-l-(--tint) bg-fd-card px-2.5 py-1.5 font-mono text-[11px] shadow-md"
            style={tintStyle(change.color)}
          >
            <span className="w-2 font-bold text-(--tint)">{change.sign}</span>
            <span className="font-semibold text-fd-foreground">{change.tableName}</span>
            <span className="ml-auto text-fd-muted-foreground">{change.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** SQL with its keywords in the tint. */
function ColoredSql({ sql }: { sql: string }) {
  return sql.split(/\b(select|from|where)\b/).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="font-semibold text-(--tint)">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function SqlToolsScene() {
  const codeClassName = "rounded-lg border bg-fd-card font-mono text-[11px] leading-4 shadow-md";
  return (
    <div className="flex items-center justify-center gap-4">
      <pre
        className={cn(
          codeClassName,
          "max-w-40 px-3 py-2.5 whitespace-pre-wrap text-fd-muted-foreground",
        )}
      >
        select id,email from users where active=1;
      </pre>
      <span className="flex size-8 items-center justify-center rounded-full bg-(--tint) text-fd-background shadow-md">
        <ArrowRightIcon className="size-4" />
      </span>
      <pre className={cn(codeClassName, "border-(--tint)/60 px-3.5 py-2.5 text-fd-foreground")}>
        <ColoredSql sql={"select\n  id, email\nfrom\n  users\nwhere\n  active = 1;"} />
      </pre>
    </div>
  );
}

function SnapshotLinksScene() {
  return (
    <div className="flex w-full max-w-56 items-center gap-2 rounded-md border bg-fd-card px-3 py-2 text-[11px] shadow-sm">
      <LinkIcon className="size-4 shrink-0 text-(--tint)" />
      <span className="truncate font-medium text-fd-foreground">Snapshot link</span>
      <span className="ml-auto rounded border border-(--tint) px-2 py-0.5 font-medium text-fd-foreground">
        Copy
      </span>
    </div>
  );
}

function SavingScene() {
  return (
    <div className="flex w-full max-w-56 items-center gap-2 rounded-md border bg-fd-card px-3 py-2 font-mono text-[11px] shadow-sm">
      <FileJsonIcon className="size-4 shrink-0 text-(--tint)" />
      <span className="truncate text-fd-foreground">diagram.dbts.json</span>
      <span className="ml-auto flex items-center gap-1 text-fd-muted-foreground">
        <span className="text-(--tint)">&#10003;</span>
        saved
      </span>
    </div>
  );
}

/** A repeating patch of small tables in the app's colors, and the part of it that is in view. */
const smallTableColors: TableColor[] = ["blue", "slate", "teal", "slate", "sky", "slate"];

function LargeDiagramsScene() {
  return (
    <div className="flex flex-col items-center gap-2.5">
      <span className="relative">
        <svg width="190" height="76" className="rounded-md">
          <pattern id="small-tables" width="57" height="38" patternUnits="userSpaceOnUse">
            {smallTableColors.map((color, index) => {
              const x = (index % 3) * 19 + 2;
              const y = Math.floor(index / 3) * 19 + 2;
              return (
                <g key={index}>
                  <rect x={x} y={y} width="15" height="13" rx="2" className="fill-fd-card" />
                  <rect
                    x={x}
                    y={y}
                    width="15"
                    height="4"
                    rx="1.5"
                    style={{ fill: `var(--table-${color})` }}
                  />
                </g>
              );
            })}
          </pattern>
          <rect width="190" height="76" fill="url(#small-tables)" />
        </svg>
        <span className="absolute top-[18px] left-[56px] h-10 w-[60px] rounded border-2 border-(--tint) bg-(--tint)/15" />
      </span>
      <span className="font-mono text-[11px] text-fd-foreground">2,000 tables</span>
    </div>
  );
}

/** One table, half in the light theme and half in the dark one, whatever the page's own is. */
function KeyboardAndThemesScene() {
  const halves = [
    { theme: "light", className: "border-[#d3deee] bg-white text-[#0b1324]", Icon: SunIcon },
    { theme: "dark", className: "border-[#3d3e44] bg-[#242528] text-[#e8e8eb]", Icon: MoonIcon },
  ];
  return (
    <div className="flex flex-col items-center gap-3">
      <span className="flex overflow-hidden rounded-lg shadow-md">
        {halves.map(({ theme, className, Icon }) => (
          <span
            key={theme}
            className={cn(
              "flex w-20 flex-col items-center gap-1.5 border border-t-[3px] border-t-(--tint) py-2.5 font-mono text-[11px]",
              className,
            )}
          >
            <Icon className="size-4" />
            {theme}
          </span>
        ))}
      </span>
      <span className="flex items-center gap-1">
        {["Mod", "/"].map((keyName) => (
          <kbd
            key={keyName}
            className="rounded border border-b-2 bg-fd-card px-2 py-0.5 font-mono text-[11px] text-fd-foreground"
          >
            {keyName}
          </kbd>
        ))}
      </span>
    </div>
  );
}

/**
 * The six cards, one per thing the real editor does today that the slideshow and the other
 * sections do not show.
 */
const featureCards: FeatureCard[] = [
  {
    id: "version-history",
    title: "Version history",
    description:
      "Tag a version before a big change. Compare it with the diagram as it is now, on the canvas or as a list, and restore it any time.",
    Icon: HistoryIcon,
    scene: VersionHistoryScene,
    isWide: true,
  },
  {
    id: "sql-tools",
    title: "SQL tools",
    description:
      "Format SQL for your database, or turn SQL and DBML into a diagram, on small pages of their own. What you paste stays in your browser.",
    Icon: WrenchIcon,
    scene: SqlToolsScene,
    isWide: true,
  },
  {
    id: "snapshot-links",
    title: "Snapshot links",
    description:
      "Share a copy of a diagram with one link. The copy is in the link itself, so nothing is uploaded, and whoever opens it gets a diagram of their own.",
    Icon: LinkIcon,
    scene: SnapshotLinksScene,
  },
  {
    id: "saving",
    title: "Saving on this device",
    description:
      "Diagrams autosave in the browser, or in a linked file or folder on this device. Nothing is sent to a server.",
    Icon: HardDriveIcon,
    scene: SavingScene,
  },
  {
    id: "large-diagrams",
    title: "Large diagrams",
    description:
      "Pan and zoom stay smooth with 2,000 tables, and the Memory and performance panel shows how the editor is doing.",
    Icon: GaugeIcon,
    scene: LargeDiagramsScene,
  },
  {
    id: "keyboard-and-themes",
    title: "Keyboard and themes",
    description:
      "Light and dark themes, shortcuts that follow your keyboard layout, a Keyboard shortcuts sheet, and names and announcements for screen readers.",
    Icon: KeyboardIcon,
    scene: KeyboardAndThemesScene,
  },
];

/** What the editor does today, as a grid of six cards (07-site.md, Features). */
export function FeaturesSection() {
  return (
    <section id="features" aria-labelledby="features-heading" className="scroll-mt-20">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="features-heading"
          query="SELECT feature FROM editor WHERE works_today;"
          title="A database design tool, free and without an account"
          description="Keep versions, share a diagram as a link and format SQL. Everything here works in the app now, for everyone."
        />
        <ul
          data-feature-list
          className="mt-8 sm:mt-10 grid gap-2 sm:gap-4 md:grid-cols-2 lg:grid-cols-4"
        >
          {featureCards.map((card) => (
            <li
              key={card.id}
              data-feature={card.id}
              className={cn(
                "rise-into-view flex flex-col overflow-hidden rounded-2xl border bg-fd-card shadow-lg transition-colors duration-200 hover:border-(--tint)/50",
                card.isWide && "md:col-span-2",
              )}
              style={tintStyle("blue")}
            >
              <div
                aria-hidden="true"
                className={cn(
                  "relative flex min-h-40 items-center justify-center border-b bg-fd-background px-4 py-6 max-sm:hidden",
                  card.isWide && "min-h-48",
                )}
              >
                <TintedGrid />
                <div className="relative flex w-full justify-center">{card.scene()}</div>
              </div>
              <div className="flex flex-col gap-2 p-4 sm:p-5">
                <h3 className="flex items-center gap-2.5 font-semibold">
                  <TintedIcon Icon={card.Icon} className="size-8" />
                  {card.title}
                </h3>
                <p className="text-sm text-fd-muted-foreground">{card.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
