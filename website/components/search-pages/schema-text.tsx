import { DbmlLine } from "@/components/landing/dbml-line";
import { SqlLine } from "@/components/landing/sql-line";
import type { SearchPageExample } from "@/lib/search-pages/search-pages";

/** A schema's text as an editor shows it; a long line goes on further in. */
export function SchemaText({ format, text }: Pick<SearchPageExample, "format" | "text">) {
  return (
    <pre className="min-w-0 px-4 py-5 font-mono text-[11px] leading-5 whitespace-pre-wrap sm:px-5 sm:text-[13px]">
      <code>
        {text.split("\n").map((line, index) => (
          <span key={index} className="block min-h-[1lh] pl-[6ch] -indent-[6ch] wrap-anywhere">
            {format === "ddl" ? <SqlLine text={line} /> : <DbmlLine text={line} />}
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}
