// The text of a description as a page shows it (WS-08.6). Only three marks are read, and into plain
// words: a blank line between paragraphs, backticks around code, and the `**Name.**` a paragraph can
// begin with. Everything else, HTML and other Markdown too, is text.

export type DescriptionPart = { kind: "text" | "code"; text: string };

export type DescriptionParagraph = {
  /** The name the paragraph begins with, without its full stop. */
  title: string | null;
  parts: DescriptionPart[];
};

export function splitCode(text: string): DescriptionPart[] {
  return text
    .split(/(`[^`]+`)/)
    .filter((part) => part !== "")
    .map((part) =>
      /^`[^`]+`$/.test(part)
        ? { kind: "code", text: part.slice(1, -1) }
        : { kind: "text", text: part },
    );
}

export function splitParagraphs(description: string): DescriptionParagraph[] {
  return description
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim() !== "")
    .map((paragraph) => {
      const titled = /^\*\*([^*]+?)\.?\*\*\s+([\s\S]*)$/.exec(paragraph);
      return {
        title: titled?.[1] ?? null,
        parts: splitCode(titled?.[2] ?? paragraph),
      };
    });
}
