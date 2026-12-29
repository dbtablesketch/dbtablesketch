import { ChevronDownIcon, DownloadIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  checksumCommand,
  checksumExplanation,
  extractAndStartCommands,
  formatFileSize,
  processorLabel,
} from "@/lib/download/download-commands";
import type { ShownArchive } from "@/lib/download/shown-release";

import { CommandBlock } from "./command-block";

function ArchiveDetail({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-w-0 gap-1.5">
      <h4 className="text-xs font-medium text-fd-muted-foreground">{title}</h4>
      {children}
    </div>
  );
}

/** One file of the release: its processor, size and download, and its commands on demand. */
export function BinaryArchive({ archive }: { archive: ShownArchive }) {
  return (
    <li
      className="grid min-w-0 gap-3 p-4 sm:px-5"
      data-testid="binary-archive"
      data-architecture={archive.architecture}
    >
      <div className="flex items-center gap-x-4 gap-y-3 max-sm:flex-wrap">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <p className="font-medium">
            {processorLabel(archive)}{" "}
            <span className="ml-1 text-sm font-normal text-fd-muted-foreground">
              {formatFileSize(archive.size)}
            </span>
          </p>
          <p className="mt-0.5 font-mono text-xs [overflow-wrap:anywhere] text-fd-muted-foreground">
            {archive.file_name}
          </p>
        </div>
        <a
          href={archive.downloadUrl}
          aria-label={`Download ${archive.file_name}`}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-blueprint/30 bg-blueprint/10 px-3.5 py-2 text-sm font-semibold transition-colors hover:border-blueprint/50 hover:bg-blueprint/18 max-sm:min-h-11 max-sm:w-full"
        >
          <DownloadIcon aria-hidden="true" className="size-4 text-blueprint" />
          Download
        </a>
      </div>
      <details className="group min-w-0">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded text-sm text-fd-muted-foreground transition-colors hover:text-fd-foreground max-sm:min-h-11 [&::-webkit-details-marker]:hidden">
          <ChevronDownIcon
            aria-hidden="true"
            className="size-4 -rotate-90 group-open:rotate-0 motion-safe:transition-transform"
          />
          Commands and checksum
        </summary>
        <div className="grid gap-4 pt-3">
          <ArchiveDetail title="Unpack and start">
            <CommandBlock
              commands={extractAndStartCommands(archive)}
              copyLabel={`Copy the commands that start ${archive.file_name}`}
            />
          </ArchiveDetail>
          <ArchiveDetail title="Check the download">
            <CommandBlock
              commands={[checksumCommand(archive.os, archive.file_name)]}
              copyLabel={`Copy the command that checks ${archive.file_name}`}
            />
            <p className="text-xs text-fd-muted-foreground">{checksumExplanation(archive.os)}</p>
          </ArchiveDetail>
          <ArchiveDetail title="SHA-256">
            <p className="font-mono text-xs break-all select-all">{archive.sha256}</p>
          </ArchiveDetail>
        </div>
      </details>
    </li>
  );
}
