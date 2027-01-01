import Link from "next/link";

import { Breadcrumb } from "@/components/search-pages/breadcrumb";
import {
  exampleDiagramOf,
  examplePages,
  examplePath,
  examplesOverview,
} from "@/lib/examples/example-pages";
import { examplesTrail } from "@/lib/examples/example-trail";

import { databaseName } from "./example-page-view";
import { ExamplePicture } from "./example-picture";

/** Every example with its picture, each a card that leads to its page. */
export function ExamplesOverview() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-16 sm:pt-16 sm:pb-20">
      <header className="flex flex-col items-start gap-6">
        <Breadcrumb trail={examplesTrail} />
        <h1 className="max-w-4xl text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
          {examplesOverview.heading}
        </h1>
        <p className="max-w-2xl text-lg text-fd-muted-foreground">{examplesOverview.intro}</p>
      </header>
      <ul className="mt-10 grid gap-4 sm:mt-14 md:grid-cols-2">
        {examplePages.map(({ id, summary }) => {
          const { name, dialect, tables } = exampleDiagramOf(id);
          return (
            <li
              key={id}
              data-example={id}
              className="relative flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-fd-card shadow-sm transition-colors hover:border-blueprint/50 has-focus-visible:outline-2 has-focus-visible:outline-blueprint"
            >
              <div className="border-b bg-fd-background">
                <ExamplePicture id={id} text="" className="aspect-2/1 object-contain" />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="font-display text-lg font-semibold">
                  <Link
                    href={examplePath(id)}
                    className="after:absolute after:inset-0 focus-visible:outline-none"
                  >
                    {name}
                  </Link>
                </h2>
                <p className="mt-2 text-sm text-fd-muted-foreground sm:text-base">{summary}</p>
                <p className="mt-auto pt-3 font-mono text-xs text-fd-muted-foreground">
                  {databaseName(dialect)} · {tables.length} tables
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
