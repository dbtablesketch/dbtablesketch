import { CheckIcon, GlobeIcon, ServerIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/** Browser is the app on this site, with no server; Self-Hosted runs on a server of one's own. */
export type AppEdition = "browser" | "server";

/** Which of the two has a feature. */
export type FeatureEdition = AppEdition | "both";

const editions = {
  browser: { label: "Browser", Icon: GlobeIcon, className: "text-blueprint" },
  both: { label: "Browser and Self-Hosted", Icon: CheckIcon, className: "text-blueprint" },
  server: { label: "Self-Hosted only", Icon: ServerIcon, className: "text-self-hosted" },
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
    <span
      data-edition={edition}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-current/40 bg-fd-card px-3 py-1 font-mono text-xs font-medium",
        colorClassName,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  );
}
