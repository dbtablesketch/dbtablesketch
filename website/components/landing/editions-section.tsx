import {
  BookOpenIcon,
  CheckIcon,
  CodeIcon,
  DownloadIcon,
  GlobeIcon,
  HistoryIcon,
  KeyRoundIcon,
  LinkIcon,
  type LucideIcon,
  MessageSquareIcon,
  MousePointer2Icon,
  PlusIcon,
  PresentationIcon,
  ServerIcon,
  ShieldCheckIcon,
  SquareMousePointerIcon,
  UploadIcon,
  UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { appUrl, downloadPageUrl } from "@/lib/layout.shared";
import { cn } from "@/lib/utils";

import { BrowserEditionPicture, SelfHostedEditionPicture } from "./edition-pictures";
import { SectionHeading } from "./section-heading";

type EditionFeature = { name: string; Icon: LucideIcon };

/** What Browser and Self-Hosted both have today (docs/wiki/editor). */
const sharedFeatures: EditionFeature[] = [
  { name: "Canvas", Icon: SquareMousePointerIcon },
  { name: "Code", Icon: CodeIcon },
  { name: "Import", Icon: DownloadIcon },
  { name: "Export", Icon: UploadIcon },
  { name: "Checks", Icon: ShieldCheckIcon },
  { name: "Docs", Icon: BookOpenIcon },
  { name: "Versions", Icon: HistoryIcon },
  { name: "Present", Icon: PresentationIcon },
];

/** What Self-Hosted adds today (docs/wiki/working-together, sharing, self-hosting). */
const serverFeatures: EditionFeature[] = [
  { name: "Live editing", Icon: MousePointer2Icon },
  { name: "Teams", Icon: UsersIcon },
  { name: "Access levels", Icon: ShieldCheckIcon },
  { name: "Discussions", Icon: MessageSquareIcon },
  { name: "Public links", Icon: LinkIcon },
  { name: "Single sign-on", Icon: KeyRoundIcon },
];

/** How each one runs, side by side (docs/wiki/editor/saving.md and docs/wiki/self-hosting). */
const comparison: { subject: string; browser: string; selfHosted: string }[] = [
  { subject: "runs on", browser: "your browser", selfHosted: "Docker, amd64 or arm64" },
  { subject: "storage", browser: "browser or local files", selfHosted: "SQLite or PostgreSQL" },
  { subject: "accounts", browser: "none", selfHosted: "users, teams, OpenID Connect" },
  { subject: "editing", browser: "one person", selfHosted: "live, over WebSocket" },
  { subject: "setup", browser: "open the app", selfHosted: "one docker command" },
];

function FeatureChips({
  features,
  isServerOnly = false,
}: {
  features: EditionFeature[];
  isServerOnly?: boolean;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {features.map(({ name, Icon }) => (
        <li
          key={name}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border bg-fd-background px-2.5 py-1.5 text-xs font-medium",
            isServerOnly && "border-self-hosted/60",
          )}
        >
          <Icon
            aria-hidden="true"
            className={cn("size-3.5", isServerOnly ? "text-self-hosted" : "text-blueprint")}
          />
          {name}
        </li>
      ))}
    </ul>
  );
}

type EditionPanelProps = {
  edition: "browser" | "server";
  name: string;
  /** Whether there is a server, in two or three words. */
  deployment: string;
  Icon: LucideIcon;
  picture: ReactNode;
};

/** One half of the panel: the name, that it is free, and the picture. */
function EditionPanel({ edition, name, deployment, Icon, picture }: EditionPanelProps) {
  const isServer = edition === "server";
  return (
    <div
      data-edition-card={edition}
      className={cn(
        "flex flex-col bg-linear-to-b to-transparent",
        isServer
          ? "from-self-hosted-soft/60 lg:order-2 lg:border-l"
          : "from-blueprint-soft/60 lg:order-1",
      )}
    >
      <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
        <span
          className={cn(
            "flex size-11 shrink-0 items-center justify-center rounded-lg text-fd-background max-[319px]:hidden",
            isServer ? "bg-self-hosted" : "bg-blueprint",
          )}
        >
          <Icon aria-hidden="true" className="size-6" />
        </span>
        <div>
          <h3 className="text-xl font-bold tracking-tight whitespace-nowrap sm:text-2xl">
            <span className="sr-only">DBTableSketch </span>
            {name}
          </h3>
          <p className="font-mono text-sm text-fd-muted-foreground">{deployment}</p>
        </div>
        <span
          className={cn(
            "ml-auto rounded-full px-3.5 py-1 text-sm font-bold text-fd-background",
            isServer ? "bg-self-hosted" : "bg-blueprint",
          )}
        >
          Free
        </span>
      </div>
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full">{picture}</div>
      </div>
    </div>
  );
}

/** One edition's own facts, for narrow screens, where the two are separate cards. */
function EditionFacts({ edition }: { edition: "browser" | "server" }) {
  return (
    <dl className="overflow-hidden rounded-lg border text-sm lg:hidden">
      {comparison.map((row) => (
        <div
          key={row.subject}
          className="grid grid-cols-[5.5rem_1fr] border-b last:border-b-0 odd:bg-row-alternate"
        >
          <dt className="px-3 py-2.5 font-mono text-xs leading-5 text-fd-muted-foreground">
            {row.subject}
          </dt>
          <dd className="px-3 py-2.5 font-medium">
            {edition === "server" ? row.selfHosted : row.browser}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** What each has, read across on wide screens: the subject stands between the two. */
function ComparisonTable() {
  return (
    <table className="w-full table-fixed border-collapse border-t text-xs sm:text-sm">
      <colgroup>
        <col />
        <col className="w-20 sm:w-36" />
        <col />
      </colgroup>
      <thead>
        <tr className="border-b bg-fd-muted/50">
          <th scope="col" className="px-3 py-2.5 text-right font-semibold text-blueprint sm:px-6">
            Browser
          </th>
          <td />
          <th scope="col" className="px-3 py-2.5 text-left font-semibold text-self-hosted sm:px-6">
            Self-Hosted
          </th>
        </tr>
      </thead>
      <tbody>
        {comparison.map((row) => (
          <tr key={row.subject} className="border-b odd:bg-row-alternate">
            <td className="px-3 py-3 text-right font-medium sm:px-6">{row.browser}</td>
            <th
              scope="row"
              className="px-1 py-3 text-center font-mono text-[11px] font-normal text-fd-muted-foreground sm:text-xs"
            >
              {row.subject}
            </th>
            <td className="px-3 py-3 font-medium sm:px-6">{row.selfHosted}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const buttonClassName =
  "mt-auto inline-flex items-center justify-center gap-2 rounded-md px-5 py-3 text-sm font-medium text-fd-background shadow-sm transition-opacity hover:opacity-90 max-sm:py-3.5";

/**
 * The two ways to run the app in one panel: one person in a browser beside people joined by a
 * server, then what differs, read across, and the features of each. Both are free. Shown only when
 * a release has the server's Docker image (WS-07.9).
 */
export function EditionsSection() {
  return (
    <section
      id="editions"
      aria-labelledby="editions-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <SectionHeading
        headingId="editions-heading"
        query="SELECT * FROM editions WHERE price = 0;"
        title="In the browser, or on your own server"
        description="The same editor, both free and open source. Live editing and access control need a server that connects people and holds the data, so they come with Self-Hosted."
      />
      {/* Two cards on narrow screens, so nothing of one stands beside the other; one panel on wide
          ones, where each card's parts join the panel's grid (display: contents). */}
      <div className="mt-8 grid grid-cols-1 gap-6 sm:mt-10 lg:grid-cols-2 lg:gap-0 lg:overflow-hidden lg:rounded-2xl lg:border lg:bg-fd-card lg:shadow-lg">
        <div className="overflow-hidden rounded-2xl border-2 border-blueprint/60 bg-fd-card shadow-lg lg:contents">
          <EditionPanel
            edition="browser"
            name="Browser"
            deployment="No server"
            Icon={GlobeIcon}
            picture={<BrowserEditionPicture />}
          />
          <div
            data-edition-features="browser"
            className="flex flex-col gap-4 p-4 sm:p-6 lg:order-4"
          >
            <EditionFacts edition="browser" />
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CheckIcon aria-hidden="true" className="size-4 text-blueprint" />
              <span className="lg:hidden">What you get</span>
              <span className="max-lg:hidden">In both</span>
            </p>
            <FeatureChips features={sharedFeatures} />
            <a href={appUrl} className={cn(buttonClassName, "bg-blueprint")}>
              <MousePointer2Icon aria-hidden="true" className="size-4" />
              Open the app
            </a>
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border-2 border-self-hosted/60 bg-fd-card shadow-lg lg:contents">
          <EditionPanel
            edition="server"
            name="Self-Hosted"
            deployment="Your own server"
            Icon={ServerIcon}
            picture={<SelfHostedEditionPicture />}
          />
          <div
            data-edition-features="server"
            className="flex flex-col gap-4 p-4 sm:p-6 lg:order-5 lg:border-l"
          >
            <EditionFacts edition="server" />
            <p className="flex items-center gap-2 text-sm font-semibold">
              <PlusIcon aria-hidden="true" className="size-4 text-self-hosted" />
              <span className="lg:hidden">Everything in Browser, and</span>
              <span className="max-lg:hidden">Only in Self-Hosted</span>
            </p>
            <FeatureChips features={serverFeatures} isServerOnly />
            <a href={downloadPageUrl} className={cn(buttonClassName, "bg-self-hosted")}>
              <ServerIcon aria-hidden="true" className="size-4" />
              Run your own server
            </a>
          </div>
        </div>
        <div className="hidden lg:order-3 lg:col-span-2 lg:block">
          <ComparisonTable />
        </div>
      </div>
    </section>
  );
}
