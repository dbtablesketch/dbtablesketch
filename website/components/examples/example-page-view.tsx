import { ChevronRightIcon, CodeIcon, MousePointer2Icon } from "lucide-react";

import { buttonClassName } from "@/components/control-styles";
import { CopyCommandButton } from "@/components/download/copy-command-button";
import { ArrowLinkButton } from "@/components/landing/arrow-link-button";
import { SectionHeading } from "@/components/landing/section-heading";
import { SqlLine } from "@/components/landing/sql-line";
import { tintStyle } from "@/components/landing/table-tint";
import { Breadcrumb } from "@/components/search-pages/breadcrumb";
import { sectionClassName } from "@/components/search-pages/page-sections";
import { SchemaText } from "@/components/search-pages/schema-text";
import { exampleAppLink } from "@/lib/examples/example-app-link";
import { type ExampleSqlDialect, exampleSqlDialects } from "@/lib/examples/example-diagrams";
import {
  describedGroups,
  exampleDiagramOf,
  type ExamplePage,
  examplePages,
  examplePath,
  pictureText,
} from "@/lib/examples/example-pages";
import type { PageTrailStep } from "@/lib/examples/example-trail";
import { supportedDatabases } from "@/lib/landing/product-facts";
import { appUrl, basePath } from "@/lib/layout.shared";
import { searchPageById } from "@/lib/search-pages/search-pages";
import { cn } from "@/lib/utils";

import { ExamplePicture, pictureAddress } from "./example-picture";

export function databaseName(dialect: string): string {
  return supportedDatabases.find(({ id }) => id === dialect)?.name ?? dialect;
}

function ExampleIntro({
  examplePage,
  trail,
}: {
  examplePage: ExamplePage;
  trail: readonly PageTrailStep[];
}) {
  const { dialect, tables } = exampleDiagramOf(examplePage.id);
  return (
    <header className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-4 pt-10 pb-8 sm:pt-16 sm:pb-10">
      <Breadcrumb trail={trail} />
      <h1 className="max-w-4xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
        {examplePage.heading}
      </h1>
      <p className="max-w-2xl text-lg text-fd-muted-foreground">{examplePage.intro}</p>
      <div className="flex w-full flex-wrap items-center gap-3 max-sm:*:w-full">
        <a
          href={exampleAppLink(appUrl, examplePage.id)}
          className={buttonClassName("primary", "large")}
        >
          <MousePointer2Icon aria-hidden="true" className="size-4" />
          Open in the app
        </a>
        <a href="#sql" className={buttonClassName("secondary", "large")}>
          <CodeIcon aria-hidden="true" className="size-4" />
          Get the SQL
        </a>
      </div>
      <p className="flex flex-wrap gap-x-2 gap-y-1 font-mono text-xs text-fd-muted-foreground *:whitespace-nowrap">
        <span>{tables.length} tables ·</span>
        <span>drawn for {databaseName(dialect)} ·</span>
        <span>opens as a copy of your own</span>
      </p>
    </header>
  );
}

function DiagramSection({ examplePage }: { examplePage: ExamplePage }) {
  return (
    <section id="diagram" aria-labelledby="diagram-heading" className={sectionClassName}>
      <SectionHeading
        headingId="diagram-heading"
        query="SELECT * FROM diagram;"
        title="The ER diagram"
        description="A key marks a primary key and a link a foreign key. The lines split at the end that has many rows."
      />
      <div className="mt-8 overflow-hidden rounded-2xl border bg-fd-card shadow-lg">
        <ExamplePicture id={examplePage.id} text={pictureText(examplePage)} />
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        {(["light", "dark"] as const).map((theme) => (
          <div
            key={theme}
            className={cn(
              "max-sm:w-full",
              theme === "light" ? "flex dark:hidden" : "hidden dark:flex",
            )}
          >
            <ArrowLinkButton href={pictureAddress(examplePage.id, theme)} tint={tintStyle("blue")}>
              See the picture in full size
            </ArrowLinkButton>
          </div>
        ))}
      </div>
    </section>
  );
}

function TablesSection({ examplePage }: { examplePage: ExamplePage }) {
  return (
    <section id="tables" aria-labelledby="tables-heading" className={sectionClassName}>
      <SectionHeading
        headingId="tables-heading"
        query="SELECT name, purpose FROM tables;"
        title="What each table is for"
        description="The groups are those of the diagram."
      />
      <div className="mt-8 grid gap-4 lg:grid-cols-2" style={tintStyle("blue")}>
        {describedGroups(examplePage).map(({ name, tables }) => (
          <div key={name} className="min-w-0 rounded-2xl border bg-fd-card p-5 shadow-sm">
            <h3 className="font-display text-lg font-semibold">{name ?? "Without a group"}</h3>
            <dl className="mt-3 grid gap-4">
              {tables.map((table) => (
                <div key={table.name} data-example-table={table.name}>
                  <dt className="font-mono text-sm font-semibold wrap-anywhere">{table.name}</dt>
                  <dd className="mt-1 text-sm text-fd-muted-foreground sm:text-base">
                    {table.line}
                  </dd>
                  {table.pointsTo.length > 0 && (
                    <dd className="mt-1 font-mono text-xs text-fd-muted-foreground wrap-anywhere">
                      points to {table.pointsTo.join(", ")}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}

function DecisionsSection({ decisions }: Pick<ExamplePage, "decisions">) {
  return (
    <section id="decisions" aria-labelledby="decisions-heading" className={sectionClassName}>
      <SectionHeading
        headingId="decisions-heading"
        query="SELECT decision, reason FROM design;"
        title="Why it is built this way"
        description="Three decisions worth taking over, each with the SQL that does it."
      />
      <ol className="mt-8 grid gap-4 lg:grid-cols-3">
        {decisions.map(({ title, reason, sql }) => (
          <li key={title} className="min-w-0 rounded-2xl border bg-fd-card p-5 shadow-sm">
            <h3 className="font-display text-lg font-semibold">{title}</h3>
            <p className="mt-2 text-sm text-fd-muted-foreground sm:text-base">{reason}</p>
            <ul className="mt-4 grid gap-2">
              {sql.map((line) => (
                <li key={line}>
                  <code className="block rounded-lg border bg-fd-background px-3 py-2 font-mono text-xs wrap-anywhere">
                    <SqlLine text={line} />
                  </code>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** One database's SQL, which scrolls in its box; open at first for the template's own database. */
function SqlPanel({
  examplePage,
  dialect,
}: {
  examplePage: ExamplePage;
  dialect: ExampleSqlDialect;
}) {
  const diagram = exampleDiagramOf(examplePage.id);
  const sql = diagram.sql[dialect];
  const name = databaseName(dialect);
  return (
    <details data-example-sql={dialect} open={dialect === diagram.dialect} className="group/sql">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 bg-fd-muted/50 px-3 py-3 transition-colors hover:bg-fd-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blueprint sm:px-5 [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-fd-muted-foreground group-open/sql:rotate-90 motion-safe:transition-transform"
        />
        <h3 className="font-display text-sm font-semibold sm:text-base">{name}</h3>
      </summary>
      <div className="border-t bg-fd-background">
        <div className="flex justify-end border-b px-3 py-2">
          <CopyCommandButton text={sql} label={`Copy the SQL for ${name}`} />
        </div>
        <div
          role="region"
          aria-label={`SQL for ${name}`}
          tabIndex={0}
          className="max-h-[32rem] overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blueprint"
        >
          <SchemaText format="ddl" text={sql.trimEnd()} />
        </div>
      </div>
    </details>
  );
}

function SqlSection({ examplePage }: { examplePage: ExamplePage }) {
  return (
    <section id="sql" aria-labelledby="sql-heading" className={sectionClassName}>
      <SectionHeading
        headingId="sql-heading"
        query="CREATE TABLE ...;"
        title="The SQL to take with you"
        description={`As the app exports it, for an empty database. The design is for ${databaseName(exampleDiagramOf(examplePage.id).dialect)}, and the app converted the other one.`}
      />
      <div className="mt-8 divide-y overflow-hidden rounded-2xl border bg-fd-card shadow-lg">
        {exampleSqlDialects.map((dialect) => (
          <SqlPanel key={dialect} examplePage={examplePage} dialect={dialect} />
        ))}
      </div>
      {examplePage.sqlNotes.map((note) => (
        <p key={note} className="mt-4 max-w-3xl text-sm text-fd-muted-foreground">
          {note}
        </p>
      ))}
    </section>
  );
}

function MoreExamples({ examplePage }: { examplePage: ExamplePage }) {
  const searchPage = searchPageById(examplePage.relatedSearchPage);
  return (
    <section
      id="more"
      aria-labelledby="more-heading"
      className={`${sectionClassName} pb-16 sm:pb-20`}
    >
      <SectionHeading
        headingId="more-heading"
        query="SELECT * FROM examples;"
        title="More to look at"
        description="The other designs, and where to go with a schema of your own."
      />
      <nav aria-label="Related pages" className="mt-8 flex flex-wrap gap-3">
        {examplePages
          .filter(({ id }) => id !== examplePage.id)
          .map(({ id }) => (
            <ArrowLinkButton
              key={id}
              href={`${basePath}${examplePath(id)}`}
              tint={tintStyle("teal")}
            >
              {exampleDiagramOf(id).name}
            </ArrowLinkButton>
          ))}
        <ArrowLinkButton href={`${basePath}${searchPage.path}`} tint={tintStyle("blue")}>
          {searchPage.name}
        </ArrowLinkButton>
      </nav>
    </section>
  );
}

/** The page of one example (#1586), in the look of the search pages. */
export function ExamplePageView({
  examplePage,
  trail,
}: {
  examplePage: ExamplePage;
  trail: readonly PageTrailStep[];
}) {
  return (
    <div className="flex flex-col">
      <ExampleIntro examplePage={examplePage} trail={trail} />
      <DiagramSection examplePage={examplePage} />
      <TablesSection examplePage={examplePage} />
      <DecisionsSection decisions={examplePage.decisions} />
      <SqlSection examplePage={examplePage} />
      <MoreExamples examplePage={examplePage} />
    </div>
  );
}
