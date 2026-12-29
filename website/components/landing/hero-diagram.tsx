"use client";

import { CodeIcon, Columns2Icon, type LucideIcon, SquareMousePointerIcon } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

import { type EditorView, ErDiagramIllustration } from "./er-diagram-illustration";

const editorViews: { view: EditorView; name: string; Icon: LucideIcon }[] = [
  { view: "canvas", name: "Canvas", Icon: SquareMousePointerIcon },
  { view: "code", name: "Code", Icon: CodeIcon },
  { view: "split", name: "Split", Icon: Columns2Icon },
];

/** The hero's picture in a window, with the app's own switch between canvas, code and both. */
export function HeroDiagram() {
  const [chosenView, setChosenView] = useState<EditorView>("split");
  return (
    <div className="relative mx-auto w-fit">
      <div
        aria-hidden="true"
        className="absolute -inset-6 -z-10 rounded-[3rem] bg-linear-to-br from-(--table-blue)/10 to-(--table-teal)/8 blur-3xl max-sm:hidden"
      />
      <div
        data-hero-view={chosenView}
        className="overflow-hidden rounded-2xl border bg-fd-card shadow-xl"
      >
        <div className="flex items-center justify-between gap-3 border-b p-1.5 sm:pl-4">
          <span aria-hidden="true" className="text-sm font-semibold max-sm:hidden">
            My schema
          </span>
          <div
            role="group"
            aria-label="View of the diagram"
            className="flex gap-0.5 rounded-lg border bg-fd-background p-0.5 max-sm:w-full"
          >
            {editorViews.map(({ view, name, Icon }) => {
              const isChosen = view === chosenView;
              return (
                <button
                  key={view}
                  type="button"
                  aria-pressed={isChosen}
                  onClick={() => setChosenView(view)}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 max-sm:min-h-11 max-sm:flex-1 max-sm:px-1",
                    isChosen
                      ? "bg-blueprint-soft text-fd-foreground"
                      : "text-fd-muted-foreground hover:bg-blueprint-soft/40 hover:text-fd-foreground",
                  )}
                >
                  <Icon
                    aria-hidden="true"
                    className={cn("size-3.5 max-[319px]:hidden", isChosen && "text-blueprint")}
                  />
                  {name}
                </button>
              );
            })}
          </div>
        </div>
        <ErDiagramIllustration view={chosenView} />
      </div>
    </div>
  );
}
