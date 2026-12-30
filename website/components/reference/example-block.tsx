import { CopyCommandButton } from "@/components/download/copy-command-button";

/** A text to read or copy. What is wider than the page scrolls in its own box, by keyboard too. */
export function ExampleBlock({
  text,
  label,
  copyLabel,
  testId,
}: {
  text: string;
  /** What the text is, for a screen reader. */
  label: string;
  copyLabel?: string;
  testId?: string;
}) {
  return (
    <div className="grid min-w-0 gap-2 rounded-xl border bg-fd-background p-3">
      {copyLabel !== undefined && (
        <div className="flex justify-end">
          <CopyCommandButton text={text} label={copyLabel} />
        </div>
      )}
      <pre
        tabIndex={0}
        role="group"
        aria-label={label}
        className="max-h-112 min-w-0 overflow-auto font-mono text-[13px] leading-5 text-fd-foreground"
        data-testid={testId}
      >
        <code>{text}</code>
      </pre>
    </div>
  );
}
