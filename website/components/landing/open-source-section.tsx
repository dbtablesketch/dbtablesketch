import { GitHubLogoIcon } from "@radix-ui/react-icons";
import {
  GiftIcon,
  InfinityIcon,
  type LucideIcon,
  MonitorIcon,
  MousePointer2Icon,
  ScaleIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { repositoryUrl } from "@/lib/community-links";
import type { ShownRelease } from "@/lib/download/shown-release";
import { appUrl } from "@/lib/layout.shared";

import { SectionHeading } from "./section-heading";
import { TintedGrid, TintedIcon, tintStyle } from "./table-tint";

type ProjectFact = { id: string; subject: string; value: ReactNode; Icon: LucideIcon };

function projectFacts(hasServer: boolean): ProjectFact[] {
  return [
    { id: "license", subject: "License", value: "AGPL-3.0", Icon: ScaleIcon },
    { id: "price", subject: "Price", value: "Free, every feature", Icon: GiftIcon },
    { id: "limits", subject: "Plans and limits", value: "None", Icon: InfinityIcon },
    {
      id: "runs-on",
      subject: "Runs on",
      value: hasServer ? (
        <>
          Your browser or <span className="whitespace-nowrap">Self-Hosted server</span>
        </>
      ) : (
        "Your browser"
      ),
      Icon: MonitorIcon,
    },
  ];
}

/** The project's terms in four short facts, and the page's last way into the app. */
export function OpenSourceSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section
      id="open-source"
      aria-labelledby="open-source-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <div
        className="rise-into-view relative overflow-hidden rounded-3xl border bg-fd-card shadow-lg"
        style={tintStyle("blue")}
      >
        <TintedGrid gridClassName="[mask-image:radial-gradient(ellipse_at_center,transparent_35%,black)] max-sm:hidden" />
        <div className="relative flex flex-col items-center gap-8 px-5 py-10 sm:px-10 sm:py-16">
          <SectionHeading
            headingId="open-source-heading"
            query="SELECT * FROM project WHERE free;"
            title="Free for everyone, every feature"
            description="Open source under the AGPL-3.0. No plans, paid tiers or limits."
            className="items-center text-center"
          />
          <div className="flex w-full items-center justify-center gap-3 max-sm:flex-col max-sm:*:w-full max-sm:*:justify-center max-sm:*:py-3.5">
            <a
              href={appUrl}
              className="inline-flex items-center gap-2 rounded-xl bg-blueprint px-5 py-2.5 text-sm font-medium text-fd-background shadow-sm transition-opacity hover:opacity-90"
            >
              <MousePointer2Icon aria-hidden="true" className="size-4" />
              Open the app
            </a>
            <a
              href={repositoryUrl}
              className="inline-flex items-center gap-2 rounded-xl border bg-fd-background px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent"
            >
              <GitHubLogoIcon aria-hidden="true" className="size-4" />
              Star on GitHub
            </a>
          </div>
        </div>
        <dl className="relative grid grid-cols-2 gap-x-4 gap-y-6 border-t bg-fd-background px-5 py-6 sm:px-10 lg:grid-cols-4">
          {projectFacts(shownRelease !== null).map(({ id, subject, value, Icon }) => (
            <div key={id} className="flex items-center gap-3 max-sm:flex-col max-sm:items-start">
              <TintedIcon Icon={Icon} />
              <div>
                <dt className="text-xs text-fd-muted-foreground">{subject}</dt>
                <dd className="text-sm font-semibold">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
