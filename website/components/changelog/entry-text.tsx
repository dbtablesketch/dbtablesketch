import { splitInlineMarkdown } from "@/lib/changelog/inline-markdown";

/** One changelog entry's text, with its bold, code and links. */
export function EntryText({ text }: { text: string }) {
  return splitInlineMarkdown(text).map((part, partIndex) => {
    const partKey = `${partIndex}-${part.kind}`;
    if (part.kind === "bold") {
      return (
        <strong key={partKey} className="font-semibold text-fd-foreground">
          {part.text}
        </strong>
      );
    }
    if (part.kind === "code") {
      return (
        <code
          key={partKey}
          className="rounded bg-fd-muted px-1 py-0.5 font-mono text-[0.85em] [overflow-wrap:anywhere]"
        >
          {part.text}
        </code>
      );
    }
    if (part.kind === "link") {
      return (
        <a key={partKey} className="text-blueprint underline underline-offset-4" href={part.url}>
          {part.text}
        </a>
      );
    }
    return part.text;
  });
}
