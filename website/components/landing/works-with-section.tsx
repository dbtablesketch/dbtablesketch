import { chipClassName } from "@/components/control-styles";
import { dialectExamples } from "@/lib/landing/dialect-examples";
import { hostedDatabases, namesInSentence, supportedDatabases } from "@/lib/landing/product-facts";

import { DialectSwitch } from "./dialect-switch";
import { DocsLinks } from "./docs-links";
import { SectionHeading } from "./section-heading";
import { tintStyle } from "./table-tint";

/**
 * The databases the editor works with today, as text with no logos (07-site.md, Works with): one
 * table that changes with the database a visitor picks, in the app's own SQL, and the hosted
 * databases whose dumps it reads. A test counts the names (WS-02.3).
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
        title="ER diagrams for PostgreSQL, MySQL and more"
        description={`Import a dump, draw, and export the SQL for ${namesInSentence(supportedDatabases)}. Switch the database, and the types and the SQL follow.`}
      />
      <DialectSwitch databases={supportedDatabases} examples={dialectExamples}>
        <div className="flex flex-col gap-3 border-t p-4 sm:p-5 lg:flex-row lg:items-center lg:gap-5">
          <p id="works-with-hosted-databases" className="text-sm text-fd-muted-foreground">
            Hosted? Schema dumps from these import too
          </p>
          <ul aria-labelledby="works-with-hosted-databases" className="flex flex-wrap gap-2">
            {hostedDatabases.map((hostedDatabase) => (
              <li key={hostedDatabase} className={chipClassName}>
                {hostedDatabase}
              </li>
            ))}
          </ul>
        </div>
      </DialectSwitch>
      <DocsLinks
        links={[{ docsPath: "/docs/editor/databases/", label: "How databases differ" }]}
        tint={tintStyle("blue")}
      />
    </section>
  );
}
