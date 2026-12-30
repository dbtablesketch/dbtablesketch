// How the website's buttons, switches, chips and badges look, in one place, so the landing page,
// the changelog and the Download page stay alike. The colors come from `--tint` (table-tint.tsx),
// which is blue where nothing sets it.
import { cn } from "@/lib/utils";

type ButtonLook = "primary" | "secondary" | "soft" | "quiet";
type ButtonSize = "large" | "medium" | "small";

const buttonLooks: Record<ButtonLook, string> = {
  /** The one thing to do next. */
  primary: "bg-blueprint text-fd-background shadow-sm transition-opacity hover:opacity-90",
  /** The other choice beside a primary button, and small tools such as Copy. */
  secondary: "border bg-fd-card text-fd-foreground shadow-sm transition-colors hover:bg-fd-accent",
  /** Every other action, in its section's color. */
  soft: "border border-(--tint)/30 bg-(--tint)/10 text-fd-foreground transition-colors hover:border-(--tint)/50 hover:bg-(--tint)/18",
  /** An action of less weight beside a soft one. */
  quiet:
    "border border-transparent text-fd-muted-foreground transition-colors hover:bg-fd-muted hover:text-fd-foreground",
};

const buttonSizes: Record<ButtonSize, string> = {
  large: "gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold max-sm:min-h-12",
  medium: "gap-2 rounded-xl px-4 py-2 text-sm font-semibold max-sm:min-h-11",
  small: "gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold max-sm:min-h-11 max-sm:px-3",
};

export function buttonClassName(look: ButtonLook, size: ButtonSize = "medium"): string {
  return cn("inline-flex items-center justify-center", buttonSizes[size], buttonLooks[look]);
}

/** The frame of a switch, whose options stand side by side in it at every width. */
export const switchClassName = "gap-1 rounded-xl border bg-fd-card p-1 shadow-sm";

/** A switch of many options: framed like the others, and pills in rows on a phone. */
export const wrappingSwitchClassName =
  "flex flex-wrap gap-1.5 sm:w-fit sm:gap-1 sm:rounded-xl sm:border sm:bg-fd-card sm:p-1 sm:shadow-sm";

type SwitchColor = "browser" | "server";

const chosenOptionColors: Record<SwitchColor, string> = {
  browser: "bg-blueprint-soft text-fd-foreground ring-blueprint/40",
  server: "bg-self-hosted-soft text-fd-foreground ring-self-hosted/40",
};

const otherOptionColors: Record<SwitchColor, string> = {
  browser: "text-fd-muted-foreground hover:bg-blueprint-soft/40 hover:text-fd-foreground",
  server: "text-fd-muted-foreground hover:bg-self-hosted-soft/40 hover:text-fd-foreground",
};

/** An option of a switch: filled and outlined in its color when chosen. */
export function switchOptionClassName({
  isChosen,
  color = "browser",
  isWrapping = false,
}: {
  isChosen: boolean;
  color?: SwitchColor;
  /** Whether it stands in a switch that turns into pills on a phone. */
  isWrapping?: boolean;
}): string {
  return cn(
    "rounded-lg text-sm font-semibold ring-1 ring-inset transition-colors duration-200 max-sm:min-h-11",
    isWrapping && "max-sm:rounded-full max-sm:px-3.5 sm:px-4 sm:py-1.5",
    isChosen
      ? chosenOptionColors[color]
      : cn(otherOptionColors[color], "ring-transparent", isWrapping && "max-sm:ring-fd-border"),
  );
}

/** A short fact or name in a row of its kind. */
export const chipClassName =
  "inline-flex items-center gap-1.5 rounded-full bg-(--tint)/10 px-3 py-1.5 text-xs font-medium";

/** A word beside a name, such as Beta. */
export const badgeClassName =
  "inline-flex items-center rounded-full bg-(--tint)/12 px-2 py-0.5 font-sans text-[11px] leading-4 font-medium text-fd-foreground";
