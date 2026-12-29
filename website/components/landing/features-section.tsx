import {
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

const versionChanges = [
  { tableName: "invoices", sign: "+", label: "added", color: "var(--table-green)" },
  { tableName: "orders", sign: "~", label: "changed", color: "var(--table-amber)" },
  { tableName: "old_bills", sign: "-", label: "removed", color: "var(--table-rose)" },
];

function VersionHistoryScene() {
  return (
    <div className="flex flex-col items-center gap-4">
      <span className="flex items-center gap-2 rounded-md border bg-fd-card px-3 py-1.5 text-[11px] shadow-sm">
        <HistoryIcon className="size-3.5 shrink-0 text-blueprint" />
        <span className="font-medium text-fd-foreground">Before the billing change</span>
        <span className="text-fd-muted-foreground">&rarr; Current diagram</span>
      </span>
      <div className="flex gap-2.5">
        {versionChanges.map((change) => (
          <span
            key={change.tableName}
            className="flex flex-col gap-0.5 rounded-md border-2 bg-fd-card px-2.5 py-1.5 font-mono text-[11px] shadow-sm"
            style={{ borderColor: change.color }}
          >
            <span className="font-semibold text-fd-foreground">
              {change.sign} {change.tableName}
            </span>
            <span className="text-fd-muted-foreground">{change.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

const formattedSql = `select
  id,
  email
from
  users;`;

function SqlToolsScene() {
  const codeClassName =
    "rounded-md border bg-fd-card px-3 py-2 font-mono text-[11px] leading-4 shadow-sm";
  return (
    <div className="flex items-center justify-center gap-3">
      <pre className={cn(codeClassName, "max-w-44 whitespace-pre-wrap text-fd-muted-foreground")}>
        select id, email from users;
      </pre>
      <span className="text-blueprint">&rarr;</span>
      <pre className={cn(codeClassName, "border-blueprint text-fd-foreground")}>{formattedSql}</pre>
    </div>
  );
}

function SnapshotLinksScene() {
  return (
    <div className="flex w-full max-w-56 items-center gap-2 rounded-md border bg-fd-card px-3 py-2 text-[11px] shadow-sm">
      <LinkIcon className="size-4 shrink-0 text-blueprint" />
      <span className="truncate font-medium text-fd-foreground">Snapshot link</span>
      <span className="ml-auto rounded border border-blueprint px-2 py-0.5 font-medium text-blueprint">
        Copy
      </span>
    </div>
  );
}

function SavingScene() {
  return (
    <div className="flex w-full max-w-56 items-center gap-2 rounded-md border bg-fd-card px-3 py-2 font-mono text-[11px] shadow-sm">
      <FileJsonIcon className="size-4 shrink-0 text-blueprint" />
      <span className="truncate text-fd-foreground">diagram.dbts.json</span>
      <span className="ml-auto flex items-center gap-1 text-fd-muted-foreground">
        <span className="text-blueprint">&#10003;</span>
        saved
      </span>
    </div>
  );
}

function LargeDiagramsScene() {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="many-tables-pattern h-[46px] w-[166px]" />
      <span className="font-mono text-[11px] text-fd-muted-foreground">2,000 tables</span>
    </div>
  );
}

function KeyboardAndThemesScene() {
  const keyCapClassName =
    "rounded border border-b-2 bg-fd-card px-2 py-0.5 font-mono text-[11px] text-fd-foreground";
  return (
    <div className="flex items-center gap-4">
      <span className="flex items-center gap-1">
        <kbd className={keyCapClassName}>Mod</kbd>
        <kbd className={keyCapClassName}>/</kbd>
      </span>
      <span className="flex overflow-hidden rounded-md border shadow-sm">
        <span className="flex size-7 items-center justify-center bg-fd-background">
          <SunIcon className="size-3.5 text-key" />
        </span>
        <span className="flex size-7 items-center justify-center bg-fd-foreground">
          <MoonIcon className="size-3.5 text-fd-background" />
        </span>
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
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-20 border-y bg-fd-card/50"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="features-heading"
          query="SELECT feature FROM editor WHERE works_today;"
          title="What you can do today"
          description="Everything here works in the app now, for everyone, with no account."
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
                "flex flex-col overflow-hidden rounded-lg border bg-fd-background shadow-sm",
                card.isWide && "md:col-span-2",
              )}
            >
              <div
                aria-hidden="true"
                className={cn(
                  "blueprint-grid flex max-sm:hidden min-h-36 items-center justify-center border-b px-4 py-6",
                  card.isWide && "min-h-40",
                )}
              >
                {card.scene()}
              </div>
              <div className="flex flex-col gap-1.5 p-4 sm:gap-2 sm:p-5">
                <h3 className="flex items-center gap-2 font-semibold">
                  <card.Icon aria-hidden="true" className="size-4 text-blueprint" />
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
