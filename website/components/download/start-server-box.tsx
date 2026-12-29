"use client";

import { type ReactNode, useState } from "react";

import { cn } from "@/lib/utils";

import { CopyCommandButton } from "./copy-command-button";

type StartServerBoxProps = {
  dockerCommand: string;
  /** The text of `compose.yaml`. */
  composeFile: string;
  composeCommand: string;
  /** The line under the box, for the chosen way to start. */
  notes: Record<StartMethod, ReactNode>;
};

export type StartMethod = "docker" | "compose";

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
 * The landing page and the Download page both show it.
 */
export function StartServerBox({
  dockerCommand,
  composeFile,
  composeCommand,
  notes,
}: StartServerBoxProps) {
  const [chosenMethod, setChosenMethod] = useState<StartMethod>("docker");
  const isCompose = chosenMethod === "compose";
  const command = isCompose ? composeCommand : dockerCommand;
  return (
    <div>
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
                <CopyCommandButton key={composeFile} text={composeFile} label="Copy compose.yaml" />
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
            key={command}
            text={command}
            label={isCompose ? "Copy the Compose command" : "Copy the Docker command"}
          />
        </div>
      </div>
      <p aria-live="polite" className="mt-3 text-sm text-fd-muted-foreground">
        {notes[chosenMethod]}
      </p>
    </div>
  );
}
