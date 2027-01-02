import { CopyCommandButton } from "./copy-command-button";

/** Shell lines in a code block, one per line, each selectable as plain text, with a Copy button. */
export function CommandBlock({ commands, copyLabel }: { commands: string[]; copyLabel: string }) {
  const text = commands.join("\n");
  return (
    <div className="flex items-start gap-3 rounded-lg border bg-fd-background p-2 pl-3">
      <pre className="min-w-0 flex-1 py-1 font-mono text-[13px] leading-5 [overflow-wrap:anywhere] whitespace-pre-wrap text-fd-foreground">
        <code>{text}</code>
      </pre>
      <CopyCommandButton text={text} label={copyLabel} />
    </div>
  );
}
