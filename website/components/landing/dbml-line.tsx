/** One line of DBML: keywords in blue, types, comments and texts muted, settings teal. */
export function DbmlLine({ text }: { text: string }) {
  if (/^(\/\/|\s+')/.test(text)) {
    return <span className="text-fd-muted-foreground">{text}</span>;
  }
  const [, keyword, afterKeyword] = /^(TableGroup|Table|Note|Ref:)(.*)$/.exec(text) ?? [];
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
