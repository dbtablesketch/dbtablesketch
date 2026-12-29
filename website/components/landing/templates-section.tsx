import { MousePointer2Icon } from "lucide-react";

import {
  diagramTemplates,
  readDrawnBox,
  type TemplateDrawing,
  templateDrawings,
} from "@/lib/landing/diagram-templates";
import { appUrl } from "@/lib/layout.shared";

import { SectionHeading } from "./section-heading";

/** A table's header in the app, in diagram units, as the drawings measure it. */
const drawnHeaderHeight = 34;

/** The template's own tables and groups, small, as its card in the app draws them. */
function TemplatePicture({ drawing }: { drawing: TemplateDrawing }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      className="h-24 w-full overflow-visible"
    >
      {drawing.groups.map(readDrawnBox).map(({ color, ...place }, index) => (
        <rect
          key={index}
          {...place}
          rx="16"
          fillOpacity="0.12"
          style={{ fill: `var(--table-${color})` }}
        />
      ))}
      {drawing.tables.map(readDrawnBox).map(({ color, ...place }, index) => (
        <g key={index}>
          <rect
            {...place}
            rx="8"
            className="fill-fd-card stroke-fd-border"
            vectorEffect="non-scaling-stroke"
          />
          <rect
            {...place}
            height={drawnHeaderHeight}
            rx="8"
            style={{ fill: `var(--table-${color})` }}
          />
        </g>
      ))}
    </svg>
  );
}

/** The complete diagrams on the app's start page. The cards are no links: the app makes the copy. */
export function TemplatesSection() {
  return (
    <section
      id="templates"
      aria-labelledby="templates-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:py-20"
    >
      <SectionHeading
        headingId="templates-heading"
        query="SELECT * FROM templates;"
        title="Start from a template"
        description="Complete diagrams with groups, notes and sample data. Choose one on the app's start page, and it opens as a diagram of your own."
      />
      <ul
        data-template-list
        className="mt-8 sm:mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5"
      >
        {diagramTemplates.map((template) => {
          const drawing = templateDrawings[template.id];
          return (
            <li
              key={template.id}
              data-template={template.id}
              className="flex flex-col max-sm:first:col-span-2 overflow-hidden rounded-lg border bg-fd-card shadow-sm"
            >
              <div className="blueprint-grid border-b bg-fd-background p-3">
                {drawing && <TemplatePicture drawing={drawing} />}
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
                <h3 className="text-sm font-semibold">{template.name}</h3>
                <p className="text-xs text-fd-muted-foreground max-sm:hidden">{template.summary}</p>
                <p className="mt-auto sm:pt-2 font-mono text-[11px] text-fd-muted-foreground">
                  {template.databaseName} · {template.tableCount} tables
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <a
        href={appUrl}
        className="mt-8 inline-flex items-center gap-2 max-sm:w-full max-sm:justify-center rounded-md border bg-fd-card px-5 py-2.5 max-sm:py-3.5 text-sm font-medium transition-colors hover:bg-fd-accent"
      >
        <MousePointer2Icon aria-hidden="true" className="size-4" />
        Choose one in the app
      </a>
    </section>
  );
}
