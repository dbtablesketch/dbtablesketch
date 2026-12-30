import type { ReactNode } from "react";

/** A long part of a section, folded: the browser opens it by itself, and its search finds it. */
export function FoldedPart({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details className="min-w-0">
      <summary className="w-fit cursor-pointer rounded text-sm font-medium text-fd-foreground max-sm:py-2">
        {title}
      </summary>
      <div className="mt-2 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">{children}</div>
    </details>
  );
}
