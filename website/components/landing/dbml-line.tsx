/** One line of DBML: keywords in blue, types and comments muted, settings teal. */
export function DbmlLine({ text }: { text: string }) {
  if (text.startsWith("//")) {
    return <span className="text-fd-muted-foreground">{text}</span>;
  }
  const [, keyword, afterKeyword] = /^(Table|Ref:)(.*)$/.exec(text) ?? [];
  if (keyword !== undefined) {
    return (
      <>
        <span className="text-blueprint">{keyword}</span>
        {afterKeyword}
      </>
    );
  }
  const [, name, type, setting] = /^(\s+\S*)(\s+[^\s[]*)?(\s*\[.*)?$/.exec(text) ?? [];
  if (name === undefined) {
    return text;
  }
  return (
    <>
      {name}
      <span className="text-fd-muted-foreground">{type}</span>
      <span className="text-key">{setting}</span>
    </>
  );
}
