/** A column's name with the space after it, its type, and the rest of the line; a keyword is no name. */
const columnLinePattern =
  /^(\s+(?![A-Z]+\b)\S+\s)([A-Za-z][\w.]*(?:\([^)]*\))?(?:\[\]| unsigned\b)?)(.*)$/;

/** Keywords in blue and texts muted. */
function SqlText({ text }: { text: string }) {
  return text.split(/('[^']*'|\b[A-Z_]{2,}\b)/).map((part, index) =>
    index % 2 === 0 ? (
      part
    ) : (
      <span
        key={index}
        className={part.startsWith("'") ? "text-fd-muted-foreground" : "text-blueprint"}
      >
        {part}
      </span>
    ),
  );
}

/** One line of a CREATE TABLE: keywords in blue, a column's type in teal, texts muted. */
export function SqlLine({ text }: { text: string }) {
  const [, name, type, rest] = columnLinePattern.exec(text) ?? [];
  if (name === undefined || type === undefined || rest === undefined) {
    return <SqlText text={text} />;
  }
  return (
    <>
      {name}
      <span className="text-key">{type}</span>
      <SqlText text={rest} />
    </>
  );
}
