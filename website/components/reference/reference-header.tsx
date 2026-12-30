import Link from "next/link";
import type { ReactNode } from "react";

import { exampleServerAddress } from "@/lib/reference/example-server";

import { inlineCodeClassName } from "./description-text";
import { LinkedHeading } from "./linked-heading";

/** The top of a reference page: which release it is of, and where what it describes runs (WS-08.4). */
export function ReferenceHeader({
  title,
  version,
  subject,
  children,
}: {
  title: string;
  version: string;
  /** What runs on one's own server: `API`. */
  subject: string;
  children: ReactNode;
}) {
  return (
    <header className="grid gap-4" data-testid="reference-header">
      <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
      <div className="grid max-w-3xl gap-3 text-fd-muted-foreground sm:text-lg">{children}</div>
      <p className="max-w-3xl rounded-2xl border border-dashed px-5 py-4 text-sm leading-6 text-fd-muted-foreground">
        This page describes release{" "}
        <span className="font-mono font-semibold text-fd-foreground" data-testid="version">
          {version}
        </span>
        . The {subject} runs on{" "}
        <Link className="text-blueprint underline underline-offset-4" href="/download">
          your own server
        </Link>
        , not on this website. Put your server&apos;s address in place of{" "}
        <code className={inlineCodeClassName}>{exampleServerAddress}</code>.
      </p>
    </header>
  );
}

/** A list of links to the sections of the page. */
export function ReferenceContents({
  label,
  entries,
}: {
  label: string;
  entries: { sectionId: string; name: string; summary: string | null }[];
}) {
  return (
    <nav aria-label={label}>
      <ul className="grid gap-px overflow-hidden rounded-2xl border bg-fd-border">
        {entries.map((entry) => (
          <li key={entry.sectionId} className="bg-fd-card">
            <a
              className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-2.5 text-sm transition-colors hover:bg-fd-accent"
              href={`#${entry.sectionId}`}
            >
              <code className="font-mono font-semibold [overflow-wrap:anywhere]">{entry.name}</code>
              {entry.summary !== null && (
                <span className="text-fd-muted-foreground">{entry.summary}</span>
              )}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** A group of sections under one heading. */
export function ReferenceGroup({
  headingId,
  title,
  children,
}: {
  headingId: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={headingId} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">
      <LinkedHeading level="h2" id={headingId} className="text-2xl font-bold tracking-tight">
        {title}
      </LinkedHeading>
      {children}
    </section>
  );
}
