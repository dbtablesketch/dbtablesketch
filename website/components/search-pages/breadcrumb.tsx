import Link from "next/link";

type BreadcrumbStep = {
  name: string;
  /** From the site's root: `/examples/`. */
  path: string;
};

/** The way from the site's first page to this one, whose name comes last and is no link. */
export function Breadcrumb({ trail }: { trail: readonly BreadcrumbStep[] }) {
  return (
    <nav aria-label="Breadcrumb" className="font-mono text-sm text-fd-muted-foreground">
      <ol className="flex flex-wrap gap-x-2">
        {trail.map(({ name, path }, index) =>
          index === trail.length - 1 ? (
            <li key={path} aria-current="page">
              {name}
            </li>
          ) : (
            <li key={path} className="flex gap-x-2">
              <Link
                href={path}
                className="underline-offset-4 hover:text-fd-foreground hover:underline"
              >
                {name}
              </Link>
              <span aria-hidden="true">/</span>
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}
