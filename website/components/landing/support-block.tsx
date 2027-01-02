import { HeartIcon } from "lucide-react";
import Link from "next/link";

import { buttonClassName } from "@/components/control-styles";

/** Leads to the page about sponsors, which says how to become one and how to help without money. */
export function SupportBlock() {
  return (
    <div
      data-support-block
      className="relative flex items-center justify-between gap-5 border-t bg-fd-background px-5 py-6 max-sm:flex-col max-sm:items-stretch sm:px-10"
    >
      <div>
        <h3 className="font-semibold">Support the project</h3>
        <p className="mt-1 max-w-2xl text-sm text-fd-muted-foreground">
          Support pays for the domain, the tools and services behind the development, and the time
          that goes into it. Every feature stays free either way.
        </p>
      </div>
      <Link href="/sponsor" className={`${buttonClassName("secondary")} shrink-0`}>
        <HeartIcon aria-hidden="true" className="size-4" />
        Sponsor
      </Link>
    </div>
  );
}
