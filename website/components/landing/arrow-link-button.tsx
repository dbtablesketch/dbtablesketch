import { ArrowRightIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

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
      className="group mt-auto inline-flex items-center justify-between gap-3 self-start rounded-xl border border-(--tint)/30 bg-(--tint)/10 py-2 pr-2 pl-4 text-sm font-semibold transition-colors duration-200 hover:border-(--tint)/50 hover:bg-(--tint)/18 max-sm:w-full max-sm:py-2.5"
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
