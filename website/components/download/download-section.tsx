import type { ReactNode } from "react";

/** A section of the Download page: its title, a line of text and what it shows. */
export function DownloadSection({
  headingId,
  title,
  description,
  testId,
  children,
}: {
  headingId: string;
  title: string;
  description: ReactNode;
  testId: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={headingId} className="grid min-w-0 gap-6" data-testid={testId}>
      <div className="grid gap-2">
        <h2 id={headingId} className="text-2xl font-bold tracking-tight">
          {title}
        </h2>
        <p className="max-w-2xl text-fd-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  );
}
