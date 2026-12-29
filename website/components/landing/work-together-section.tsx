import {
  KeyRoundIcon,
  LinkIcon,
  type LucideIcon,
  MessageSquareIcon,
  ShieldCheckIcon,
  SquareMousePointerIcon,
  UsersIcon,
} from "lucide-react";

import { serverSlides } from "@/lib/landing/showcase-slides";
import { downloadPageUrl } from "@/lib/layout.shared";

import { FeatureShowcase } from "./feature-showcase";
import { SectionHeading } from "./section-heading";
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
 * the server's Docker image (WS-07.9), since the app in the browser has none of it.
 */
export function WorkTogetherSection() {
  return (
    <section
      id="work-together"
      aria-labelledby="work-together-heading"
      className="scroll-mt-20 overflow-hidden border-y bg-fd-card/50 py-20"
    >
      <div className="mx-auto w-full max-w-6xl px-4">
        <SectionHeading
          headingId="work-together-heading"
          query="SELECT * FROM team JOIN diagrams;"
          title="On your own server, work together"
          description="Run DBTableSketch yourself, and your team draws on the same diagrams. They stay on your server."
        />
        <div className="mt-10 grid gap-8 lg:grid-cols-[2fr_3fr]">
          <TeamDemo />
          <ul
            data-server-feature-list
            className="grid content-center gap-x-8 gap-y-7 sm:grid-cols-2"
          >
            {serverFeatures.map((feature) => (
              <li
                key={feature.id}
                data-server-feature={feature.id}
                className="flex flex-col gap-1.5"
              >
                <h3 className="flex items-center gap-2 font-semibold">
                  <feature.Icon aria-hidden="true" className="size-4 text-blueprint" />
                  {feature.title}
                </h3>
                <p className="text-sm text-fd-muted-foreground">{feature.description}</p>
              </li>
            ))}
          </ul>
        </div>
        <p className="mt-20 font-mono text-sm text-blueprint">-- what your own server looks like</p>
      </div>
      <FeatureShowcase
        showcaseId="server-showcase"
        slides={serverSlides}
        tabListName="Features of your own server"
        demoName="the server slides"
        tabListClassName="grid-cols-3 sm:grid-cols-5"
      />
      <div className="mx-auto mt-8 flex w-full max-w-6xl justify-center px-4">
        <a
          href={downloadPageUrl}
          className="inline-flex items-center gap-2 rounded-md border bg-fd-card px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent"
        >
          Run your own server
        </a>
      </div>
    </section>
  );
}
