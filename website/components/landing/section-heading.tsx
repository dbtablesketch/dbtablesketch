import { cn } from "@/lib/utils";

type SectionHeadingProps = {
  /** The h2's id, which the section names itself by (aria-labelledby). */
  headingId: string;
  /** A short line of SQL or a SQL comment above the title, such as `SELECT * FROM roadmap;`. */
  query: string;
  title: string;
  description: string;
  className?: string;
};

/** The line of SQL as an editor colors it: keywords in blue, the rest and comments quiet. */
function QueryLine({ query }: { query: string }) {
  if (query.startsWith("--")) {
    return query;
  }
  return query.split(/\b([A-Z]{2,})\b/).map((part, index) =>
    index % 2 === 1 ? (
      <span key={index} className="font-semibold text-blueprint">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/** The heading every landing section uses: a line of SQL, the title and a line of text. */
export function SectionHeading({
  headingId,
  query,
  title,
  description,
  className,
}: SectionHeadingProps) {
  return (
    <div className={cn("flex flex-col items-start gap-3", className)}>
      <p className="font-mono text-sm text-fd-muted-foreground">
        <QueryLine query={query} />
      </p>
      <h2
        id={headingId}
        className="max-w-3xl text-3xl font-bold tracking-tight text-balance sm:text-4xl"
      >
        {title}
      </h2>
      <p className="max-w-2xl text-fd-muted-foreground sm:text-lg">{description}</p>
    </div>
  );
}
