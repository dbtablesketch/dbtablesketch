import {
  BotIcon,
  FileTextIcon,
  KeyRoundIcon,
  type LucideIcon,
  MessageSquareTextIcon,
  ShieldCheckIcon,
  Undo2Icon,
} from "lucide-react";

import { AiDemo } from "./ai-demo";
import { SectionHeading } from "./section-heading";

const promises: { name: string; Icon: LucideIcon }[] = [
  { name: "No API key", Icon: KeyRoundIcon },
  { name: "The app sends nothing", Icon: ShieldCheckIcon },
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

/** Working with an AI: the visitor's own chat, and a review before anything changes. */
export function AiSection() {
  return (
    <section id="ai" aria-labelledby="ai-heading" className="scroll-mt-20 overflow-hidden border-b">
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="ai-heading"
          query="-- works with any AI chat"
          title="Bring your own AI, keep control"
          description="Ask the AI you already use about your schema. You see each change on the diagram before you accept it."
        />
        <ul className="mt-5 flex flex-wrap gap-2">
          {promises.map(({ name, Icon }) => (
            <li
              key={name}
              className="inline-flex items-center gap-1.5 rounded-full border bg-fd-card px-3 py-1.5 text-xs font-medium"
            >
              <Icon aria-hidden="true" className="size-3.5 text-(--table-violet)" />
              {name}
            </li>
          ))}
        </ul>
        <AiDemo />
        <ul
          data-ai-feature-list
          className="relative mt-8 grid gap-3 sm:mt-10 sm:gap-4 md:grid-cols-3"
        >
          {aiFeatures.map((feature) => (
            <li
              key={feature.id}
              className="flex flex-col gap-1.5 rounded-lg border bg-fd-card p-4 shadow-sm sm:p-5"
            >
              <h3 className="flex items-center gap-2 font-semibold">
                <feature.Icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-(--table-violet)"
                />
                {feature.title}
              </h3>
              <p className="text-sm text-fd-muted-foreground">{feature.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
