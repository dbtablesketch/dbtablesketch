const phpKeywords = new Set([
  "class",
  "extends",
  "function",
  "new",
  "public",
  "return",
  "use",
  "void",
]);

/** One line of PHP: keywords in blue, texts teal, comments muted. */
export function PhpLine({ text }: { text: string }) {
  if (/^\s*(\/\/|\/\*|\*)/.test(text)) {
    return <span className="text-fd-muted-foreground">{text}</span>;
  }
  return text.split(/('[^']*'|->|\b[a-z]+\b)/).map((part, index) => {
    if (part.startsWith("'")) {
      return (
        <span key={index} className="text-key">
          {part}
        </span>
      );
    }
    if (part === "->") {
      // An arrow goes to the next line whole.
      return (
        <span key={index}>
          <wbr />
          <span className="whitespace-nowrap">{part}</span>
        </span>
      );
    }
    return phpKeywords.has(part) ? (
      <span key={index} className="text-blueprint">
        {part}
      </span>
    ) : (
      part
    );
  });
}
