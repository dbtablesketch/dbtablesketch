import { FileCodeIcon, MessageSquareTextIcon } from "lucide-react";

import { CopyCommandButton } from "@/components/download/copy-command-button";
import { SectionHeading } from "@/components/landing/section-heading";
import { tintStyle } from "@/components/landing/table-tint";
import { PanelTitle } from "@/components/panel-title";
import type { SearchPageText } from "@/lib/search-pages/search-pages";

import { sectionClassName } from "./page-sections";
import { SchemaText } from "./schema-text";

const textIcons = { prompt: MessageSquareTextIcon, migration: FileCodeIcon } as const;

/** A text that belongs to the example, to read and to copy. The prompt is long and scrolls. */
export function ExampleText({
  id,
  query,
  title,
  description,
  fileName,
  format,
  text,
  copyLabel,
}: SearchPageText) {
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className={sectionClassName}>
      <SectionHeading headingId={headingId} query={query} title={title} description={description} />
      <figure
        className="mt-8 overflow-hidden rounded-2xl border bg-fd-background shadow-lg"
        style={tintStyle("teal")}
      >
        <PanelTitle Icon={textIcons[id]} title={fileName}>
          <CopyCommandButton text={text} label={copyLabel} />
        </PanelTitle>
        <div
          data-example-text
          // A keyboard has to reach what scrolls.
          {...(format === "plain" && {
            role: "region",
            "aria-label": fileName,
            tabIndex: 0,
            className:
              "max-h-[28rem] overflow-y-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--tint)",
          })}
        >
          <SchemaText format={format} text={text} />
        </div>
      </figure>
    </section>
  );
}
