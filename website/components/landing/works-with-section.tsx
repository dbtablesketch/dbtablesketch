import { DatabaseIcon } from "lucide-react";

import { hostedDatabases, supportedDatabases } from "@/lib/landing/product-facts";

import { SectionHeading } from "./section-heading";
import { TintedGrid, tintStyle } from "./table-tint";

/**
 * The databases the editor works with today, as text with no logos (07-site.md, Works with).
 * Static, so each name is read once and a test can count them (WS-02.3).
 */
export function WorksWithSection() {
  return (
    <section
      id="works-with"
      aria-labelledby="works-with-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <SectionHeading
        headingId="works-with-heading"
        query="SELECT name FROM databases;"
        title="Works with your database"
        description="Draw for these databases, import their dumps and export their SQL."
      />
      <div className="rise-into-view mt-8 overflow-hidden rounded-2xl border bg-fd-card shadow-lg sm:mt-10">
        <ul
          data-database-list
          aria-label="Databases"
          className="grid grid-cols-2 gap-px bg-fd-border sm:grid-cols-5"
        >
          {supportedDatabases.map((database) => (
            <li
              key={database.id}
              data-database={database.id}
              className="relative flex items-center gap-3 bg-fd-card p-4 max-sm:last:col-span-2 sm:flex-col sm:gap-4 sm:py-8"
              style={tintStyle("blue")}
            >
              <TintedGrid gridClassName="[mask-image:linear-gradient(black,transparent_55%)] max-sm:hidden" />
              <span className="relative flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--tint)/10 text-(--tint) sm:size-16 sm:rounded-2xl">
                <DatabaseIcon aria-hidden="true" className="size-5 sm:size-8" />
              </span>
              <span className="relative font-semibold sm:text-lg">{database.name}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-3 border-t p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-5">
          <p id="works-with-hosted-databases" className="text-sm text-fd-muted-foreground">
            Schema dumps from hosted databases too
          </p>
          <ul aria-labelledby="works-with-hosted-databases" className="flex flex-wrap gap-2">
            {hostedDatabases.map((hostedDatabase) => (
              <li
                key={hostedDatabase}
                className="rounded-full border bg-fd-background px-3 py-1.5 text-xs font-medium"
              >
                {hostedDatabase}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
