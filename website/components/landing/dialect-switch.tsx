"use client";

import { CodeIcon, SquareMousePointerIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { switchOptionClassName, wrappingSwitchClassName } from "@/components/control-styles";
import { PanelTitle } from "@/components/panel-title";
import type { DialectExample } from "@/lib/landing/dialect-examples";
import type { ProductDatabase } from "@/lib/landing/product-facts";
import { cn } from "@/lib/utils";

import { SchemaTableCard } from "./schema-table-card";
import { SqlLine } from "./sql-line";
import { TintedGrid, tintStyle } from "./table-tint";

type DialectSwitchProps = {
  databases: readonly ProductDatabase[];
  /** The same table for each database, by the database's id. */
  examples: readonly DialectExample[];
  /** What stands at the foot of the box, whatever database is chosen. */
  children: ReactNode;
};

/**
 * One table, and the database it is for: picking another one changes the types on the canvas and
 * the SQL beside it, as in the app; types are teal on both sides. Every database's SQL is laid out in the same place, so the box
 * keeps its height, and only the chosen one is seen and read.
 */
export function DialectSwitch({ databases, examples, children }: DialectSwitchProps) {
  const [chosenId, setChosenId] = useState(databases[0]?.id);
  const chosenExample = examples.find((example) => example.id === chosenId);
  if (chosenExample === undefined) {
    return null;
  }

  return (
    <div data-dialect-switch={chosenId} className="mt-8 sm:mt-10">
      <ul data-database-list aria-label="Databases" className={wrappingSwitchClassName}>
        {databases.map((database) => {
          const isChosen = database.id === chosenId;
          return (
            <li key={database.id} data-database={database.id}>
              <button
                type="button"
                aria-pressed={isChosen}
                onClick={() => setChosenId(database.id)}
                className={switchOptionClassName({ isChosen, isWrapping: true })}
              >
                {database.name}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="rise-into-view mt-5 overflow-hidden rounded-2xl border bg-fd-card shadow-lg sm:mt-6">
        <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <figure
            className="flex min-w-0 flex-col border-b bg-fd-background lg:border-r lg:border-b-0"
            style={tintStyle("blue")}
          >
            <PanelTitle Icon={SquareMousePointerIcon} title="On the canvas" />
            <div className="relative flex flex-1 items-center justify-center px-4 py-8 sm:py-10">
              <TintedGrid />
              <SchemaTableCard
                tableName="orders"
                className="w-full max-w-72"
                typeClassName="text-key"
                columns={chosenExample.columns.map((column, index) => ({
                  ...column,
                  key: index === 0 ? "primary" : undefined,
                }))}
              />
            </div>
          </figure>
          <figure className="flex min-w-0 flex-col bg-fd-background" style={tintStyle("teal")}>
            <PanelTitle Icon={CodeIcon} title="Exported SQL" />
            <div className="grid flex-1 items-start py-5 sm:py-8">
              {examples.map((example) => (
                <pre
                  key={example.id}
                  data-dialect-sql={example.id}
                  aria-hidden={example.id !== chosenId}
                  className={cn(
                    "col-start-1 row-start-1 min-w-0 px-4 font-mono text-[11px] leading-5 whitespace-pre-wrap sm:px-5 sm:text-[13px] sm:leading-6",
                    example.id !== chosenId && "invisible",
                  )}
                >
                  <code>
                    {example.sql.split("\n").map((line, index) => (
                      // A long line goes on further in, so each column still starts at the left.
                      <span
                        key={index}
                        className="block min-h-[1lh] pl-[6ch] -indent-[6ch] wrap-anywhere"
                      >
                        <SqlLine text={line} />
                        {"\n"}
                      </span>
                    ))}
                  </code>
                </pre>
              ))}
            </div>
          </figure>
        </div>
        {children}
      </div>
    </div>
  );
}
