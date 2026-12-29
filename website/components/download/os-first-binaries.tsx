"use client";

import { useEffect, useState } from "react";

import type { ArchiveOs, OsGroup } from "@/lib/download/download-commands";
import { orderForVisitor, type VisitorArchitecture, visitorOs } from "@/lib/download/visitor-os";

import { BinaryArchive } from "./binary-archive";

/** The part of `navigator.userAgentData` the page reads (Chromium only, not in TypeScript's DOM). */
type UserAgentData = {
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>;
};

/** What the page knows about the visitor's computer once it runs. */
type Visitor = { os: ArchiveOs | null; architecture: VisitorArchitecture };

/** `x86` or `arm` where the browser tells, else null. */
async function readArchitecture(userAgentData: UserAgentData | undefined): Promise<string | null> {
  try {
    const values = await userAgentData?.getHighEntropyValues?.(["architecture"]);
    return values?.architecture || null;
  } catch {
    return null;
  }
}

/**
 * WS-07.5: the OS groups as the build ordered them (the manifest's order, which the static HTML
 * and a page without JavaScript keep), then, once the page runs, the visitor's OS first.
 * `data-ordered-for` says the reordering ran and for which OS (`unknown` when none).
 */
export function OsFirstBinaries({ groups }: { groups: OsGroup[] }) {
  const [visitor, setVisitor] = useState<Visitor | null>(null);
  const orderedGroups =
    visitor === null ? groups : orderForVisitor(groups, visitor.os, visitor.architecture);
  const orderedFor = visitor === null ? undefined : (visitor.os ?? "unknown");

  useEffect(() => {
    let isCurrent = true;
    const userAgentData = (navigator as Navigator & { userAgentData?: UserAgentData })
      .userAgentData;
    const os = visitorOs({ userAgent: navigator.userAgent, platform: userAgentData?.platform });
    void (async () => {
      const architecture = os === "macos" ? await readArchitecture(userAgentData) : null;
      if (!isCurrent) {
        return;
      }
      setVisitor({ os, architecture });
    })();
    return () => {
      isCurrent = false;
    };
  }, []);

  return (
    <div
      className="divide-y overflow-hidden rounded-xl border bg-fd-card shadow-sm"
      data-testid="os-groups"
      data-ordered-for={orderedFor}
    >
      {orderedGroups.map((group) => (
        <section
          key={group.os}
          aria-labelledby={`binaries-${group.os}`}
          className="grid md:grid-cols-[11rem_minmax(0,1fr)]"
          data-os={group.os}
        >
          <div className="flex items-center gap-2 bg-(--row-alternate) px-4 py-3 max-md:border-b sm:px-5 md:flex-col md:items-start md:border-r md:py-4">
            <h3 id={`binaries-${group.os}`} className="font-semibold">
              {group.label}
            </h3>
            {group.os === orderedFor && (
              <span className="rounded-full bg-blueprint/12 px-2 py-0.5 text-[11px] font-medium text-blueprint">
                Your system
              </span>
            )}
          </div>
          <ul className="min-w-0 divide-y">
            {group.archives.map((archive) => (
              <BinaryArchive key={archive.file_name} archive={archive} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
