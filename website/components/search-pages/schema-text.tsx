import { DbmlLine } from "@/components/landing/dbml-line";
import { SqlLine } from "@/components/landing/sql-line";
import type { SearchPageExample, SearchPageText } from "@/lib/search-pages/search-pages";
import { cn } from "@/lib/utils";

import { PhpLine } from "./php-line";

type TextFormat = SearchPageExample["format"] | SearchPageText["format"];

function TextLine({ format, text }: { format: TextFormat; text: string }) {
  switch (format) {
    case "ddl":
      return <SqlLine text={text} />;
    case "dbml":
      return <DbmlLine text={text} />;
    case "php":
      return <PhpLine text={text} />;
    case "plain":
      return text;
  }
}

/** A text as an editor shows it: a long line of code goes on further in, one of words does not. */
export function SchemaText({ format, text }: { format: TextFormat; text: string }) {
  return (
    <pre className="min-w-0 px-4 py-5 font-mono text-[11px] leading-5 whitespace-pre-wrap sm:px-5 sm:text-[13px]">
      <code>
        {text.split("\n").map((line, index) => (
          <span
            key={index}
            className={cn(
              "block min-h-[1lh] wrap-anywhere",
              format !== "plain" && "pl-[6ch] -indent-[6ch]",
            )}
          >
            <TextLine format={format} text={line} />
            {"\n"}
          </span>
        ))}
      </code>
    </pre>
  );
}
