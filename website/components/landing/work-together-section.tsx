import {
  KeyRoundIcon,
  LinkIcon,
  type LucideIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  SquareMousePointerIcon,
  UsersIcon,
} from "lucide-react";

import {
  dockerComposeCommand,
  dockerComposeFile,
  dockerRunCommand,
} from "@/lib/download/download-commands";
import type { ShownRelease } from "@/lib/download/shown-release";

import { SectionHeading } from "./section-heading";
import { SelfHostCommand } from "./self-host-command";
import { selfHostedTint, TintedIcon } from "./table-tint";
import { TeamDemo } from "./team-demo";

type ServerFeature = { id: string; title: string; description: string; Icon: LucideIcon };

/** What a server adds to the editor today (docs/wiki/working-together, sharing, self-hosting). */
const serverFeatures: ServerFeature[] = [
  {
    id: "live-editing",
    title: "Edit at the same time",
    description:
      "See who is here, their pointers and what they have selected, on the canvas and in the code.",
    Icon: SquareMousePointerIcon,
  },
  {
    id: "teams",
    title: "Teams",
    description: "Invite people with a link, give them roles, and sort diagrams into folders.",
    Icon: UsersIcon,
  },
  {
    id: "access",
    title: "Access for each diagram",
    description:
      "Decide who can view, comment, edit or manage access, and invite a guest to one diagram.",
    Icon: ShieldCheckIcon,
  },
  {
    id: "discussions",
    title: "Discussions",
    description:
      "Talk about a table, a group or the whole diagram beside it, and resolve what is settled.",
    Icon: MessageSquareIcon,
  },
  {
    id: "public-links",
    title: "Public links",
    description: "Let anyone with the link look at a diagram and its docs, without an account.",
    Icon: LinkIcon,
  },
  {
    id: "single-sign-on",
    title: "Single sign-on",
    description:
      "People sign in with the account they have at your organization, over OpenID Connect.",
    Icon: KeyRoundIcon,
  },
];

/**
 * What people can do together on a server of their own. The page shows it only when a release has
 * the server's Docker image (WS-07.9), since the app in the browser has none of it. It ends with
 * the Docker command, from the Download page's own source, or a Compose file.
 */
export function WorkTogetherSection({ shownRelease }: { shownRelease: ShownRelease }) {
  return (
    <section
      id="work-together"
      aria-labelledby="work-together-heading"
      className="scroll-mt-20 overflow-hidden py-14 sm:py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4">
        <SectionHeading
          headingId="work-together-heading"
          query="SELECT * FROM team JOIN diagrams;"
          title="Self-host it, design together"
          description="Self-Hosted runs on your own server with Docker. Everyone works on the same diagrams, and the data stays on your infrastructure."
        />
        <div className="mt-8 sm:mt-10 grid gap-8 lg:grid-cols-[2fr_3fr]">
          <TeamDemo />
          <ul
            data-server-feature-list
            style={selfHostedTint}
            className="grid content-center grid-cols-2 gap-x-4 gap-y-4 sm:gap-x-8 sm:gap-y-7"
          >
            {serverFeatures.map((feature) => (
              <li
                key={feature.id}
                data-server-feature={feature.id}
                className="flex flex-col gap-1.5"
              >
                <h3 className="flex items-center gap-2.5 font-semibold max-sm:text-sm">
                  <TintedIcon Icon={feature.Icon} className="size-8" />
                  {feature.title}
                </h3>
                <p className="text-sm text-fd-muted-foreground max-sm:hidden">
                  {feature.description}
                </p>
              </li>
            ))}
          </ul>
        </div>
        <SelfHostCommand
          dockerCommand={dockerRunCommand(shownRelease)}
          composeFile={dockerComposeFile(shownRelease)}
          composeCommand={dockerComposeCommand}
        />
      </div>
    </section>
  );
}
