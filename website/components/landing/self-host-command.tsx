"use client";

import { useState } from "react";

import { CopyCommandButton } from "@/components/download/copy-command-button";
import { serverAddress } from "@/lib/download/download-commands";
import { downloadPageUrl } from "@/lib/layout.shared";
import { cn } from "@/lib/utils";

type SelfHostCommandProps = {
  dockerCommand: string;
  /** The text of `compose.yaml`. */
  composeFile: string;
  composeCommand: string;
};

type StartMethod = "docker" | "compose";

const startMethods: { method: StartMethod; name: string }[] = [
  { method: "docker", name: "Docker" },
  { method: "compose", name: "Compose" },
];

/** The file with its names quiet and its values clear, so the eye finds what matters. */
function ComposeFileText({ composeFile }: { composeFile: string }) {
  return composeFile
    .trimEnd()
    .split("\n")
    .map((line, index) => {
      const [, name = "", value = ""] = /^(\s*(?:- |[\w-]+:))(.*)$/.exec(line) ?? [];
      return (
        <span key={index}>
          <span className="text-fd-muted-foreground">{name}</span>
          {value}
          {"\n"}
        </span>
      );
    });
}

/**
 * How to start a server, in one box: a switch between Docker and Compose on top, and the command
 * below it. Compose's file slides open between them, so the switch never moves under the pointer.
 */
export function SelfHostCommand({
  dockerCommand,
  composeFile,
  composeCommand,
}: SelfHostCommandProps) {
  const [chosenMethod, setChosenMethod] = useState<StartMethod>("docker");
  const isCompose = chosenMethod === "compose";
  const command = isCompose ? composeCommand : dockerCommand;
  return (
    <div className="mt-8 sm:mt-10">
      <div
        data-self-host={chosenMethod}
        className="overflow-hidden rounded-xl border bg-fd-background shadow-sm"
      >
        <div
          role="group"
          aria-label="How to start the server"
          className="flex gap-1 border-b bg-fd-card p-1.5"
        >
          {startMethods.map(({ method, name }) => {
            const isChosen = method === chosenMethod;
            return (
              <button
                key={method}
                type="button"
                aria-pressed={isChosen}
                onClick={() => setChosenMethod(method)}
                className={cn(
                  "rounded-lg px-4 py-1.5 text-sm font-medium transition-colors duration-200 max-sm:min-h-11 max-sm:flex-1",
                  isChosen
                    ? "bg-self-hosted-soft text-fd-foreground"
                    : "text-fd-muted-foreground hover:bg-self-hosted-soft/40 hover:text-fd-foreground",
                )}
              >
                {name}
              </button>
            );
          })}
        </div>
        <div
          inert={!isCompose}
          className={cn(
            "grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-300 motion-safe:ease-out",
            isCompose ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
          )}
        >
          <div className="overflow-hidden">
            <div className="relative border-b p-4">
              <p className="mb-3 font-mono text-xs text-fd-muted-foreground">compose.yaml</p>
              <pre className="font-mono text-sm leading-6 [overflow-wrap:anywhere] whitespace-pre-wrap text-fd-foreground max-sm:text-[11px] max-sm:leading-5">
                <code data-self-host-compose-file>
                  <ComposeFileText composeFile={composeFile} />
                </code>
              </pre>
              <div className="absolute top-3 right-3">
                <CopyCommandButton text={composeFile} label="Copy compose.yaml" />
              </div>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 p-3 pl-4">
          <p className="min-w-0 flex-1 font-mono text-sm [overflow-wrap:anywhere] text-fd-foreground">
            <span aria-hidden="true" className="text-self-hosted select-none">
              ${" "}
            </span>
            <code data-self-host-command>{command}</code>
          </p>
          <CopyCommandButton
            key={chosenMethod}
            text={command}
            label={isCompose ? "Copy the Compose command" : "Copy the Docker command"}
          />
        </div>
      </div>
      <p aria-live="polite" className="mt-3 text-sm text-fd-muted-foreground">
        {isCompose
          ? "Save the file with a setup token of your own, run the command, then open "
          : "One command, then open "}
        <code className="font-mono">{serverAddress}</code> to set it up.
      </p>
      <a
        href={downloadPageUrl}
        className="mt-5 inline-flex items-center justify-center rounded-md bg-self-hosted px-5 py-2.5 text-sm font-medium text-fd-background shadow-sm transition-opacity hover:opacity-90 max-sm:w-full max-sm:py-3.5"
      >
        Run your own server
      </a>
    </div>
  );
}
