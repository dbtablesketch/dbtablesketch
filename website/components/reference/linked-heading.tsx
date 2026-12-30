import { LinkIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A heading that is a link to itself, so its address can be copied and shared (WS-08.7). */
export function LinkedHeading({
  level: Heading,
  id,
  className,
  children,
}: {
  level: "h2" | "h3";
  id: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Heading id={id} className={cn("group/heading scroll-mt-20", className)}>
      <a href={`#${id}`} className="[overflow-wrap:anywhere]">
        {children}
        <LinkIcon
          aria-hidden="true"
          className="ml-2 inline size-4 text-fd-muted-foreground opacity-0 transition-opacity group-focus-within/heading:opacity-100 group-hover/heading:opacity-100 [@media(hover:none)]:opacity-100"
        />
      </a>
    </Heading>
  );
}
