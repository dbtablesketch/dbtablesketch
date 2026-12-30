import { ArrowRightIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { buttonClassName } from "@/components/control-styles";
import { cn } from "@/lib/utils";

/** A link as a soft button in its tint, whose arrow moves under the pointer. */
export function ArrowLinkButton({
  href,
  tint,
  children,
}: {
  href: string;
  tint: CSSProperties;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      style={tint}
      className={cn(
        buttonClassName("soft"),
        "group mt-auto justify-between gap-3 self-start pr-2 max-sm:w-full",
      )}
    >
      {children}
      <span
        aria-hidden="true"
        className="flex size-7 items-center justify-center rounded-lg bg-(--tint) text-fd-background"
      >
        <ArrowRightIcon className="size-4 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:translate-x-0.5" />
      </span>
    </a>
  );
}
