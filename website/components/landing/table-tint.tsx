import type { LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

/**
 * The app's table colors (`--table-*` in global.css) that the page draws with. To stay easy on the
 * eyes the page itself uses blue and teal, and the others only where a color says something, such
 * as what was added or removed.
 */
export type TableColor =
  "blue" | "sky" | "cyan" | "teal" | "green" | "rose" | "pink" | "violet" | "slate";

/** Sets `--tint`, which `text-(--tint)`, `bg-(--tint)/15` and the like read below it. */
export function tintStyle(color: TableColor): CSSProperties {
  return { "--tint": `var(--table-${color})` } as CSSProperties;
}

/** The same for what only a server has: Self-Hosted's green. */
export const selfHostedTint = { "--tint": "var(--self-hosted)" } as CSSProperties;

/** An icon on a soft tile of the tint around it. */
export function TintedIcon({ Icon, className }: { Icon: LucideIcon; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-lg bg-(--tint)/10 text-(--tint)",
        className,
      )}
    >
      <Icon className="size-4.5" />
    </span>
  );
}

/**
 * The canvas grid under a soft wash of the tint, as the background of the box around it. Where text
 * stands right on it, `gridClassName` fades or hides the grid, so no line runs through the text.
 */
export function TintedGrid({
  className,
  gridClassName,
}: {
  className?: string;
  gridClassName?: string;
}) {
  return (
    <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0", className)}>
      <span className={cn("blueprint-grid absolute inset-0", gridClassName)} />
      <span className="absolute inset-0 bg-linear-to-br from-(--tint)/7 via-(--tint)/2 to-transparent" />
    </span>
  );
}
