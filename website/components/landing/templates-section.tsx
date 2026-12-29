import {
  diagramTemplates,
  readDrawnBox,
  type TemplateDrawing,
  templateDrawings,
} from "@/lib/landing/diagram-templates";
import { appUrl } from "@/lib/layout.shared";
import { cn } from "@/lib/utils";

import { ArrowLinkButton } from "./arrow-link-button";
import { SectionHeading } from "./section-heading";
import { TintedGrid, tintStyle } from "./table-tint";
import { WindowPicture } from "./window-picture";

/** A table's header in the app, in diagram units, as the drawings measure it. */
const drawnHeaderHeight = 34;

/** The template of the page's screenshots, shown large with one of them. */
const largeTemplateId = "online-shop";

/** The template's own tables and groups, small, as its card in the app draws them. */
function TemplatePicture({ drawing }: { drawing: TemplateDrawing }) {
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${drawing.width} ${drawing.height}`}
      className="relative h-24 w-full overflow-visible opacity-75 saturate-50 transition-[filter,opacity] duration-300 group-hover:opacity-100 group-hover:saturate-100 sm:h-28"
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
        className="mt-8 sm:mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
      >
        {diagramTemplates.map((template) => {
          const drawing = templateDrawings[template.id];
          const isLarge = template.id === largeTemplateId;
          return (
            <li
              key={template.id}
              data-template={template.id}
              className={cn(
                "group rise-into-view flex flex-col overflow-hidden rounded-2xl border bg-fd-card shadow-lg transition-[border-color,translate] duration-200 hover:border-(--tint)/50 motion-safe:hover:-translate-y-0.5",
                isLarge && "col-span-2 lg:row-span-2",
              )}
              style={tintStyle("blue")}
            >
              <div
                className={cn(
                  "relative flex items-center border-b bg-fd-background",
                  isLarge ? "flex-1 overflow-hidden max-lg:aspect-[16/9]" : "p-3 sm:p-4",
                )}
              >
                {isLarge ? (
                  <WindowPicture
                    screenshot="stage"
                    imageClassName="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <>
                    <TintedGrid />
                    {drawing && <TemplatePicture drawing={drawing} />}
                  </>
                )}
              </div>
              <div
                className={cn("flex flex-col gap-1.5 p-3 sm:p-4", isLarge ? "sm:p-5" : "flex-1")}
              >
                <h3 className={cn("font-semibold", isLarge ? "text-lg" : "text-sm")}>
                  {template.name}
                </h3>
                <p
                  className={cn(
                    "text-fd-muted-foreground max-sm:hidden",
                    isLarge ? "text-sm" : "text-xs",
                  )}
                >
                  {template.summary}
                </p>
                <p className="mt-auto font-mono text-[11px] text-fd-muted-foreground sm:pt-2">
                  {template.databaseName} · {template.tableCount} tables
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex">
        <ArrowLinkButton href={appUrl} tint={tintStyle("blue")}>
          Choose one in the app
        </ArrowLinkButton>
      </div>
    </section>
  );
}
