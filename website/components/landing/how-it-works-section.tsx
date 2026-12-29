import type { ReactNode } from "react";

import { DbTableSketchLogo } from "@/components/dbtablesketch-logo";
import { exportFormatGroups, exportFormats, importFormats } from "@/lib/landing/product-facts";

import { SectionHeading } from "./section-heading";

type FormatTableProps = {
  headingId: string;
  tableName: string;
  /** What the table holds, such as `4 rows`. */
  size: string;
  children: ReactNode;
};

/** The frame of a list of formats, drawn as a database table: its name and size on top. */
function FormatTable({ headingId, tableName, size, children }: FormatTableProps) {
  return (
    <div className="overflow-hidden rounded-lg border bg-fd-card font-mono text-sm shadow-sm">
      <h3
        id={headingId}
        className="border-b bg-blueprint-soft px-4 py-2 text-xs font-normal text-fd-foreground"
      >
        {tableName} · {size}
      </h3>
      {children}
    </div>
  );
}

const formatRowClassName = "border-b px-4 py-2.5 last:border-b-0 even:bg-row-alternate";

/** What import reads, one row per format. The landing page tests count the rows (WS-02.3). */
function ImportFormatTable() {
  const headingId = "import-formats-heading";
  return (
    <FormatTable
      headingId={headingId}
      tableName="import_formats"
      size={`${importFormats.length} rows`}
    >
      <ul data-format-list="import" aria-labelledby={headingId}>
        {importFormats.map((format) => (
          <li key={format.id} data-import-format={format.id} className={formatRowClassName}>
            <span className="block font-semibold text-fd-foreground">{format.name}</span>
            <span className="block font-sans text-xs text-fd-muted-foreground max-sm:hidden">
              {format.detail}
            </span>
          </li>
        ))}
      </ul>
    </FormatTable>
  );
}

/**
 * What export writes, one row per kind with its formats as badges, so the table stays about as
 * tall as the import one. The landing page tests count the badges (WS-02.3).
 */
function ExportFormatTable() {
  const headingId = "export-formats-heading";
  return (
    <FormatTable
      headingId={headingId}
      tableName="export_formats"
      size={`${exportFormats.length} formats`}
    >
      <ul data-format-list="export" aria-labelledby={headingId}>
        {exportFormatGroups.map((group) => (
          <li key={group.id} data-export-group={group.id} className={formatRowClassName}>
            <span className="block font-semibold text-fd-foreground">{group.name}</span>
            <ul aria-label={group.name} className="my-1.5 flex flex-wrap gap-1.5">
              {group.formats.map((format) => (
                <li
                  key={format.id}
                  data-export-format={format.id}
                  className="rounded border bg-fd-background px-1.5 py-0.5 text-[11px] text-fd-foreground"
                >
                  {format.name}
                </li>
              ))}
            </ul>
            <span className="block font-sans text-xs text-fd-muted-foreground max-sm:hidden">
              {group.detail}
            </span>
          </li>
        ))}
      </ul>
    </FormatTable>
  );
}

/** A dashed line that carries formats along: down on narrow screens, across on wide ones. */
function FormatFlowLine() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center">
      <span className="format-flow-line format-flow-line-down block h-10 w-0.5 lg:hidden" />
      <span className="format-flow-line format-flow-line-across hidden h-0.5 w-full lg:block" />
    </div>
  );
}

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
        title="From a dump to a diagram and back"
        description="Bring in the schema you have, edit it, then take it out as SQL, migrations for your framework, documentation or an image."
      />
      <div className="mt-8 sm:mt-10 grid gap-0 lg:grid-cols-[minmax(0,1fr)_4rem_auto_4rem_minmax(0,1fr)] lg:items-center">
        <ImportFormatTable />
        <FormatFlowLine />
        <div className="blueprint-grid flex flex-col items-center gap-3 rounded-xl border-2 border-blueprint bg-fd-card px-8 py-8 text-center shadow-sm ring-4 ring-blueprint/15">
          <DbTableSketchLogo className="size-12 rounded-lg" />
          <p className="font-semibold">DBTableSketch</p>
          <p className="font-mono text-xs text-fd-muted-foreground">your diagram, in the browser</p>
        </div>
        <FormatFlowLine />
        <ExportFormatTable />
      </div>
    </section>
  );
}
