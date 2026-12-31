"use client";

import { usePathname } from "next/navigation";
import type { MouseEvent } from "react";

import { switchClassName, switchOptionClassName } from "@/components/control-styles";
import { basePath } from "@/lib/base-path";
import { docsPageInOtherVersion } from "@/lib/docs-version";
import type { SiteChannel } from "@/lib/site-channel";
import { cn } from "@/lib/utils";

const versionChoices = [
  { channel: "stable", label: "Stable" },
  { channel: "beta", label: "Beta" },
] as const;

const optionClassName = "flex flex-1 items-center justify-center px-3 py-1";

/**
 * At the top of the docs' sidebar once the site has two versions (WS-04.3): the version the reader
 * is in and a link to the same page of the other. A plain anchor, since that is a build of its own.
 */
export function DocsVersionSwitch({
  channel,
  otherDocsPages,
}: {
  channel: SiteChannel;
  otherDocsPages: string[];
}) {
  const pagePath = usePathname();
  const otherPageAt = (heading: string) =>
    docsPageInOtherVersion(basePath, channel, pagePath, otherDocsPages, heading);

  /** The heading is only in the browser's address, so the link takes it over when it is used. */
  function keepHeading(event: MouseEvent<HTMLAnchorElement>): void {
    event.currentTarget.href = otherPageAt(window.location.hash);
  }

  return (
    <nav aria-label="Version of the docs" className={cn("flex", switchClassName)}>
      {versionChoices.map((choice) => {
        const isChosen = choice.channel === channel;
        const className = cn(switchOptionClassName({ isChosen }), optionClassName);
        return isChosen ? (
          <span key={choice.channel} aria-current="true" className={className}>
            {choice.label}
          </span>
        ) : (
          <a
            key={choice.channel}
            href={otherPageAt("")}
            onClick={keepHeading}
            onAuxClick={keepHeading}
            className={className}
          >
            {choice.label}
          </a>
        );
      })}
    </nav>
  );
}
