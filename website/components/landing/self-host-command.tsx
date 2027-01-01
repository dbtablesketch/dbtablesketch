import { StartServerBox } from "@/components/download/start-server-box";
import {
  dockerComposeCommand,
  dockerComposeFile,
  dockerRunCommand,
  serverAddress,
} from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";
import { basePath, downloadPageUrl } from "@/lib/layout.shared";

import { ArrowLinkButton } from "./arrow-link-button";
import { selfHostedTint } from "./table-tint";

/** The end of the server section: how to start one, and the way to the Download page. */
export function SelfHostCommand({ shownRelease }: { shownRelease: ShownRelease }) {
  const address = <code className="font-mono">{serverAddress}</code>;
  return (
    <div className="mt-8 sm:mt-10">
      <StartServerBox
        dockerCommand={dockerRunCommand(shownRelease)}
        composeFile={dockerComposeFile(shownRelease)}
        composeCommand={dockerComposeCommand}
        notes={{
          docker: <>One command, then open {address} to set it up.</>,
          compose: (
            <>
              Save the file with a setup token of your own, run the command, then open {address} to
              set it up.
            </>
          ),
        }}
      />
      <div className="mt-5 flex flex-wrap gap-3">
        <ArrowLinkButton href={downloadPageUrl} tint={selfHostedTint}>
          Run your own server
        </ArrowLinkButton>
        <ArrowLinkButton href={`${basePath}/docs/self-hosting/docker/`} tint={selfHostedTint}>
          How to run it with Docker
        </ArrowLinkButton>
      </div>
    </div>
  );
}
