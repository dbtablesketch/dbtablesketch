import { BotIcon } from "lucide-react";

import { PanelTitle } from "@/components/panel-title";
import { installWithAiPrompt } from "@/lib/download/install-with-ai";
import { loadShownRelease } from "@/lib/download/load-shown-release";
import type { ShownRelease } from "@/lib/download/shown-release";

import { CopyCommandButton } from "./copy-command-button";

/**
 * WS-05.2, WS-07.7: the Install with AI prompt with its Copy button, on `/download/` and the
 * getting started page (`<InstallWithAi />` in docs/wiki/getting-started.md). Nothing without a
 * shown release (D3 of the download-page plan): the prompt installs that release.
 */
export function InstallWithAi({ release = loadShownRelease() }: { release?: ShownRelease | null }) {
  if (release === null) {
    return null;
  }
  const prompt = installWithAiPrompt(release);
  return (
    <section aria-labelledby="install-with-ai" className="grid gap-6" data-testid="install-with-ai">
      <div className="grid gap-2">
        <h2 id="install-with-ai" className="text-2xl font-bold tracking-tight">
          Install with AI
        </h2>
        <p className="max-w-2xl text-fd-muted-foreground">
          Give this prompt to an AI coding agent on the computer where the server should run. It
          checks the computer, shows you each command before it runs it, and starts the server.
        </p>
      </div>
      <figure className="not-prose my-0 overflow-hidden rounded-2xl border bg-fd-background shadow-sm">
        <PanelTitle Icon={BotIcon} title="Prompt">
          <CopyCommandButton text={prompt} label="Copy the Install with AI prompt" />
        </PanelTitle>
        {/* Long, and read by an agent more than by people: it scrolls, by keyboard too. */}
        <pre
          tabIndex={0}
          role="region"
          aria-label="The Install with AI prompt"
          className="max-h-72 overflow-y-auto p-4 font-mono text-[13px] leading-6 whitespace-pre-wrap wrap-anywhere text-fd-foreground"
        >
          <code data-testid="install-with-ai-prompt">{prompt}</code>
        </pre>
      </figure>
    </section>
  );
}
