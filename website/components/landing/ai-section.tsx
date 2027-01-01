import {
  BotIcon,
  FileTextIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Undo2Icon,
} from "lucide-react";

import type { ShownRelease } from "@/lib/download/shown-release";
import { hasServerAi } from "@/lib/landing/feature-comparison";

import { AiDemo } from "./ai-demo";
import { DocsLinks } from "./docs-links";
import { EditionBadge } from "./edition-badge";
import { SectionHeading } from "./section-heading";
import { selfHostedTint, TintedIcon, tintStyle } from "./table-tint";
import { chipClassName } from "@/components/control-styles";

/** True of Take to your AI alone: a server's assistant sends the diagram to its provider. */
const promises: { name: string; Icon: LucideIcon }[] = [
  { name: "No API key", Icon: KeyRoundIcon },
  { name: "You copy, nothing is sent", Icon: ShieldCheckIcon },
  { name: "One undo", Icon: Undo2Icon },
];

type AiFeature = { id: string; title: string; description: string; Icon: LucideIcon };

/** The other ways to work with an AI today (docs/wiki/editor/links-and-tools.md, CHANGELOG.md). */
const aiFeatures: AiFeature[] = [
  {
    id: "prompts",
    title: "From an idea to a diagram",
    description:
      "Copy a prompt, tell any chat what you are building, and open the link it answers with as a diagram.",
    Icon: MessageSquareTextIcon,
  },
  {
    id: "webmcp",
    title: "Agents in your browser",
    description:
      "Over WebMCP, an agent reads the open diagram and suggests changes that you apply. Needs Chrome with WebMCP turned on.",
    Icon: BotIcon,
  },
  {
    id: "markdown",
    title: "Markdown for AI",
    description:
      "Export the schema as a short text made for an assistant: the whole diagram, a group or some tables.",
    Icon: FileTextIcon,
  },
];

/** What a server adds: the assistant and MCP (docs/wiki/ai-and-programs). */
function ServerAiCard() {
  return (
    <li
      data-server-ai
      style={selfHostedTint}
      className="flex flex-col gap-2 rounded-2xl border bg-fd-card p-4 shadow-lg sm:p-5 md:col-span-3"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="flex items-center gap-2.5 font-semibold">
          <TintedIcon Icon={SparklesIcon} className="size-8" />
          An assistant beside the canvas
        </h3>
        <EditionBadge edition="server" />
      </div>
      <p className="max-w-4xl text-sm text-fd-muted-foreground">
        Ask about the open diagram, have it reviewed, or let it draft tables, with the AI provider
        your admin sets up. Your own agents connect over MCP and propose changes. Nothing changes
        until you apply it.
      </p>
    </li>
  );
}

/**
 * Working with an AI: the visitor's own chat, and a review before anything changes. The card about
 * a server's own AI shows once the shown release has it.
 */
export function AiSection({ shownRelease }: { shownRelease: ShownRelease | null }) {
  return (
    <section id="ai" aria-labelledby="ai-heading" className="scroll-mt-20 overflow-hidden">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="ai-heading"
          query="SELECT answer FROM any_ai_chat;"
          title="Design your database schema with AI"
          description="Bring your own AI: ask the one you already use for new tables or a review. You see each change on the diagram before you accept it."
        />
        <AiDemo>
          <ul aria-label="Take to your AI" className="mb-3 flex w-full flex-wrap gap-2">
            {promises.map(({ name, Icon }) => (
              <li key={name} className={chipClassName}>
                <Icon aria-hidden="true" className="size-3.5 text-(--table-blue)" />
                {name}
              </li>
            ))}
          </ul>
        </AiDemo>
        <ul
          data-ai-feature-list
          style={tintStyle("blue")}
          className="relative mt-8 grid gap-3 sm:mt-10 sm:gap-4 md:grid-cols-3"
        >
          {aiFeatures.map((feature) => (
            <li
              key={feature.id}
              className="flex flex-col gap-1.5 rounded-2xl border bg-fd-card p-4 shadow-lg sm:p-5"
            >
              <h3 className="flex items-center gap-2.5 font-semibold">
                <TintedIcon Icon={feature.Icon} className="size-8" />
                {feature.title}
              </h3>
              <p className="text-sm text-fd-muted-foreground">{feature.description}</p>
            </li>
          ))}
          {shownRelease !== null && hasServerAi(shownRelease.version) && <ServerAiCard />}
        </ul>
        <DocsLinks
          links={[
            { docsPath: "/docs/ai-and-programs/your-own-ai/", label: "How to use your own AI" },
          ]}
          tint={tintStyle("blue")}
        />
      </div>
    </section>
  );
}
