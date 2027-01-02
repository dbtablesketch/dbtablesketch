import { EraserIcon, LockIcon, type LucideIcon, MaximizeIcon, PenToolIcon } from "lucide-react";

import { PresentationDemo } from "./presentation-demo";
import { SectionHeading } from "./section-heading";
import { TintedIcon, tintStyle } from "./table-tint";

type PresentationFact = { id: string; title: string; description: string; Icon: LucideIcon };

/** What presentation mode does today (docs/wiki/editor/canvas.md, Present). */
const presentationFacts: PresentationFact[] = [
  {
    id: "tools",
    title: "Draw as you talk",
    description:
      "A laser pointer, a pen, a highlighter, arrows, boxes and text, in five colors and three sizes.",
    Icon: PenToolIcon,
  },
  {
    id: "canvas-alone",
    title: "Only the diagram",
    description: "Menus and panels step aside. Fill the screen, and still move around and zoom.",
    Icon: MaximizeIcon,
  },
  {
    id: "locked",
    title: "Nothing moves by accident",
    description: "While you present, nobody can change a table with a wrong click.",
    Icon: LockIcon,
  },
  {
    id: "drawings-go",
    title: "No cleaning up",
    description: "Drawings are never saved. Stop presenting, and the diagram is as it was.",
    Icon: EraserIcon,
  },
];

/** Presentation mode, shown at work, with what it does in four short facts. */
export function PresentationSection() {
  return (
    <section
      id="presentation"
      aria-labelledby="presentation-heading"
      className="scroll-mt-20 overflow-hidden"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-14 sm:py-20">
        <SectionHeading
          headingId="presentation-heading"
          query="EXPLAIN SELECT * FROM your_schema;"
          title="Present your ER diagram, live"
          description="Present shows the canvas alone, for a meeting or a screen share, and lets you draw right on the diagram."
        />
        <PresentationDemo />
        <ul
          data-presentation-fact-list
          style={tintStyle("blue")}
          className="mt-8 sm:mt-10 grid grid-cols-2 gap-x-4 gap-y-4 sm:gap-x-8 sm:gap-y-7 lg:grid-cols-4"
        >
          {presentationFacts.map((fact) => (
            <li key={fact.id} className="flex flex-col gap-1.5">
              <h3 className="flex items-center gap-2.5 font-semibold max-sm:text-sm">
                <TintedIcon Icon={fact.Icon} className="size-8" />
                {fact.title}
              </h3>
              <p className="text-sm text-fd-muted-foreground max-sm:hidden">{fact.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
