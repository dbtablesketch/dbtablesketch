import {
  BookOpenIcon,
  CodeIcon,
  DatabaseIcon,
  FileJsonIcon,
  GemIcon,
  ImageIcon,
  LayersIcon,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { exportFormatGroups, exportFormats, importFormats } from "@/lib/landing/product-facts";
import { cn } from "@/lib/utils";

import { DocsLinks } from "./docs-links";
import { SectionHeading } from "./section-heading";
import { type TableColor, TintedGrid, TintedIcon, tintStyle } from "./table-tint";
import { WindowBar, WindowPicture } from "./window-picture";

type FormatLook = { color: TableColor; Icon: LucideIcon };

const otherFormatLook: FormatLook = { color: "slate", Icon: DatabaseIcon };

/** Each import format's color and icon, by its id in the facts. */
const importLooks: Record<string, FormatLook> = {
  sql: { color: "blue", Icon: DatabaseIcon },
  dbml: { color: "blue", Icon: CodeIcon },
  rails: { color: "blue", Icon: GemIcon },
  dbtablesketch: { color: "blue", Icon: FileJsonIcon },
};

/** Each kind of export's color and icon, by its id in the facts. */
const exportLooks: Record<string, FormatLook> = {
  schema: { color: "teal", Icon: DatabaseIcon },
  documentation: { color: "teal", Icon: BookOpenIcon },
  migrations: { color: "teal", Icon: LayersIcon },
  images: { color: "teal", Icon: ImageIcon },
};

const lookOf = (looks: Record<string, FormatLook>, id: string) => looks[id] ?? otherFormatLook;

/** A format as a table on the canvas: its color on top, then its name and what it is. */
function FormatCard({
  look,
  name,
  detail,
  children,
}: {
  look: FormatLook;
  name: string;
  detail?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-full items-center gap-3 rounded-xl border border-t-2 border-t-(--tint)/60 bg-fd-card p-3 shadow-sm max-[399px]:gap-2 max-[399px]:p-2.5 sm:p-3.5">
      <TintedIcon Icon={look.Icon} />
      <div className="min-w-0">
        <p className="text-sm font-semibold wrap-anywhere">{name}</p>
        {children}
        {detail !== undefined && (
          <p className="text-xs text-fd-muted-foreground max-sm:hidden">{detail}</p>
        )}
      </div>
    </div>
  );
}

/** A column's name, as tall as the space the lines beside it leave free on wide screens. */
function ColumnHeading({ headingId, children }: { headingId: string; children: ReactNode }) {
  return (
    <h3
      id={headingId}
      className="flex h-8 items-start font-mono text-xs font-medium text-fd-muted-foreground"
    >
      {children}
    </h3>
  );
}

/**
 * The relationship lines between the formats and the diagram, one from the middle of each row, in
 * its color. On narrow screens one line leads down instead.
 */
function FormatLines({ colors, isIncoming }: { colors: TableColor[]; isIncoming: boolean }) {
  return (
    <div aria-hidden="true" className="flex justify-center lg:pt-8">
      <span className="format-flow-line format-flow-line-down block h-10 w-0.5 lg:hidden" />
      <div className="relative hidden w-full lg:block">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 size-full"
          fill="none"
        >
          {colors.map((color, index) => {
            const rowMiddle = ((index + 0.5) / colors.length) * 100;
            const [startY, endY] = isIncoming ? [rowMiddle, 50] : [50, rowMiddle];
            return (
              <path
                key={index}
                d={`M0 ${startY} C55 ${startY}, 45 ${endY}, 100 ${endY}`}
                stroke={`var(--table-${color})`}
                strokeWidth="1.5"
                strokeOpacity="0.7"
                vectorEffect="non-scaling-stroke"
                className="relationship-line"
              />
            );
          })}
        </svg>
        {colors.map((color, index) => (
          <span
            key={index}
            className={cn(
              "absolute size-2.5 -translate-y-1/2 rounded-full border-2 border-fd-card",
              isIncoming ? "-left-1" : "-right-1",
            )}
            style={{
              top: `${((index + 0.5) / colors.length) * 100}%`,
              backgroundColor: `var(--table-${color})`,
            }}
          />
        ))}
      </div>
    </div>
  );
}

const formatListClassName =
  "grid flex-1 auto-rows-fr max-lg:grid-cols-2 max-lg:gap-2 sm:max-lg:gap-3";
const formatRowClassName = "lg:py-1.5";

/** What import reads into the editor and what export writes out of it, from the facts. */
export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <SectionHeading
        headingId="how-it-works-heading"
        query="INSERT INTO diagram SELECT * FROM your_dump;"
        title="SQL to ER diagram, and back to SQL"
        description="Bring in a SQL dump, a DBML file or the schema.rb of a Rails app, and edit it as a diagram. Then take it out as SQL, Laravel or AdonisJS migrations, documentation or an image."
      />
      <div
        className="rise-into-view relative mt-8 overflow-hidden rounded-2xl border bg-fd-background shadow-lg sm:mt-10"
        style={tintStyle("blue")}
      >
        <TintedGrid />
        <div className="relative grid p-4 sm:p-8 lg:grid-cols-[minmax(0,1fr)_5rem_17rem_5rem_minmax(0,1.1fr)]">
          <div className="flex flex-col">
            <ColumnHeading headingId="import-formats-heading">
              import · {importFormats.length} formats
            </ColumnHeading>
            {/* The landing page tests count the rows of both lists (WS-02.3). */}
            <ul
              data-format-list="import"
              aria-labelledby="import-formats-heading"
              className={formatListClassName}
            >
              {importFormats.map((format) => {
                const look = lookOf(importLooks, format.id);
                return (
                  <li
                    key={format.id}
                    data-import-format={format.id}
                    className={formatRowClassName}
                    style={tintStyle(look.color)}
                  >
                    <FormatCard look={look} name={format.name} detail={format.detail} />
                  </li>
                );
              })}
            </ul>
          </div>
          <FormatLines
            isIncoming
            colors={importFormats.map((format) => lookOf(importLooks, format.id).color)}
          />
          <div className="flex items-center justify-center lg:pt-8">
            <div className="w-full max-w-xs overflow-hidden rounded-xl border border-blueprint/50 bg-fd-card shadow-lg">
              <WindowBar />
              <div className="aspect-[4/3] overflow-hidden">
                <WindowPicture screenshot="stage" imageClassName="h-full w-full object-cover" />
              </div>
              <p className="border-t px-3 py-2.5 text-center text-sm font-semibold">Your diagram</p>
            </div>
          </div>
          <FormatLines
            isIncoming={false}
            colors={exportFormatGroups.map((group) => lookOf(exportLooks, group.id).color)}
          />
          <div className="flex flex-col">
            <ColumnHeading headingId="export-formats-heading">
              export · {exportFormats.length} formats
            </ColumnHeading>
            <ul
              data-format-list="export"
              aria-labelledby="export-formats-heading"
              className={cn(formatListClassName, "max-sm:grid-cols-1")}
            >
              {exportFormatGroups.map((group) => {
                const look = lookOf(exportLooks, group.id);
                return (
                  <li
                    key={group.id}
                    data-export-group={group.id}
                    className={formatRowClassName}
                    style={tintStyle(look.color)}
                  >
                    <FormatCard look={look} name={group.name}>
                      <ul aria-label={group.name} className="mt-1.5 flex flex-wrap gap-1">
                        {group.formats.map((format) => (
                          <li
                            key={format.id}
                            data-export-format={format.id}
                            className="rounded-full bg-(--tint)/8 px-2 py-0.5 text-[11px] font-medium"
                          >
                            {format.name}
                          </li>
                        ))}
                      </ul>
                    </FormatCard>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
      <DocsLinks
        links={[
          { docsPath: "/docs/editor/import/", label: "How to import a schema" },
          { docsPath: "/docs/editor/export/", label: "Every export format" },
        ]}
        tint={tintStyle("blue")}
      />
    </section>
  );
}
