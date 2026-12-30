import { badgeClassName } from "@/components/control-styles";

/** The scope a token needs for a route or a tool. */
export function ScopeChip({ scope }: { scope: string | null }) {
  return (
    <span className={badgeClassName}>
      {scope === null ? (
        "No token needed"
      ) : (
        <>
          Scope&nbsp;
          <code className="font-mono" data-testid="scope">
            {scope}
          </code>
        </>
      )}
    </span>
  );
}

/** The codes of errors, in the description's order. */
export function ErrorCodes({ codes }: { codes: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5" data-testid="error-codes">
      {codes.map((code) => (
        <li key={code}>
          <code className="inline-block rounded border bg-fd-muted px-1.5 py-0.5 font-mono text-xs [overflow-wrap:anywhere]">
            {code}
          </code>
        </li>
      ))}
    </ul>
  );
}
