import { splitCode, splitParagraphs } from "@/lib/reference/description-parts";
import { cn } from "@/lib/utils";

export const inlineCodeClassName =
  "rounded bg-fd-muted px-1 py-0.5 font-mono text-[0.85em] [overflow-wrap:anywhere] text-fd-foreground";

/** A line of a description, with its code as code and everything else as text (WS-08.6). */
export function InlineDescription({ text }: { text: string }) {
  return splitCode(text).map((part, index) =>
    part.kind === "code" ? (
      <code key={index} className={inlineCodeClassName}>
        {part.text}
      </code>
    ) : (
      part.text
    ),
  );
}

/** A description of one or more paragraphs. */
export function DescriptionText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn("grid max-w-3xl gap-3 leading-7 text-fd-muted-foreground", className)}>
      {splitParagraphs(text).map((paragraph, index) => (
        <p key={index}>
          {paragraph.title !== null && (
            <strong className="font-semibold text-fd-foreground">{paragraph.title}. </strong>
          )}
          {paragraph.parts.map((part, partIndex) =>
            part.kind === "code" ? (
              <code key={partIndex} className={inlineCodeClassName}>
                {part.text}
              </code>
            ) : (
              part.text
            ),
          )}
        </p>
      ))}
    </div>
  );
}
