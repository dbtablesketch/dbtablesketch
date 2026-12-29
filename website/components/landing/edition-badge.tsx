import { CheckIcon, GlobeIcon, ServerIcon } from "lucide-react";

import { chipClassName } from "@/components/control-styles";
import { cn } from "@/lib/utils";

/** Browser is the app on this site, with no server; Self-Hosted runs on a server of one's own. */
export type AppEdition = "browser" | "server";

/** Which of the two has a feature. */
export type FeatureEdition = AppEdition | "both";

const editions = {
  browser: { label: "Browser", Icon: GlobeIcon, className: "bg-blueprint-soft text-blueprint" },
  both: {
    label: "Browser and Self-Hosted",
    Icon: CheckIcon,
    className: "bg-blueprint-soft text-blueprint",
  },
  server: {
    label: "Self-Hosted only",
    Icon: ServerIcon,
    className: "bg-self-hosted-soft text-self-hosted",
  },
};

/** Says which of the two has what is shown, so nobody looks for it in the other. */
export function EditionBadge({
  edition,
  className,
}: {
  edition: FeatureEdition;
  className?: string;
}) {
  const { label, Icon, className: colorClassName } = editions[edition];
  return (
    <span data-edition={edition} className={cn(chipClassName, colorClassName, className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  );
}
