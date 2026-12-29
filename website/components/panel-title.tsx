import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { TintedIcon } from "./landing/table-tint";

/** The top of a panel: what it shows, with its icon in the panel's color, and a tool at the end. */
export function PanelTitle({
  Icon,
  title,
  children,
}: {
  Icon: LucideIcon;
  title: string;
  children?: ReactNode;
}) {
  return (
    <figcaption className="flex items-center gap-2.5 border-b bg-(--tint)/5 px-3 py-2.5 text-sm font-semibold">
      <TintedIcon Icon={Icon} className="size-7" />
      {title}
      {children !== undefined && <div className="ml-auto">{children}</div>}
    </figcaption>
  );
}
