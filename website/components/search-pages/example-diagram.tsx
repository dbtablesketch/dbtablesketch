import { SchemaTableCard } from "@/components/landing/schema-table-card";
import { TintedGrid } from "@/components/landing/table-tint";
import { exampleBoard, relationshipLine } from "@/lib/search-pages/relationship-line";
import type { SearchPageExample } from "@/lib/search-pages/search-pages";

/** The board's scale at each width: as large as fits beside the page's edges. */
const boardScaleClassName =
  "[--board-scale:0.5] max-[319px]:[--board-scale:0.4] min-[380px]:[--board-scale:0.65] sm:[--board-scale:1] lg:[--board-scale:0.85] xl:[--board-scale:1]";

/** What the app draws for the example: its tables on the canvas grid and the lines between them. */
export function ExampleDiagram({ tables, relationships }: SearchPageExample) {
  const tableNames = tables.map((table) => table.name).join(", ");
  const references = relationships.map(({ from, to }) => `${from} points to ${to}`).join(", ");
  return (
    <div
      role="img"
      aria-label={`ER diagram of ${tableNames}: ${references}.`}
      className="relative flex flex-1 items-center justify-center overflow-hidden py-4"
    >
      <TintedGrid />
      <div
        aria-hidden="true"
        className={`relative ${boardScaleClassName}`}
        style={{
          width: `calc(var(--board-scale) * ${exampleBoard.width}px)`,
          height: `calc(var(--board-scale) * ${exampleBoard.height}px)`,
        }}
      >
        <div
          className="absolute top-0 left-0 origin-top-left scale-(--board-scale)"
          style={exampleBoard}
        >
          <svg
            className="absolute inset-0"
            viewBox={`0 0 ${exampleBoard.width} ${exampleBoard.height}`}
            fill="none"
            {...exampleBoard}
          >
            {relationships.map((relationship) => {
              const { path, color } = relationshipLine(relationship, tables);
              return (
                <path
                  key={relationship.from}
                  d={path}
                  stroke={`var(--table-${color})`}
                  strokeWidth="1.5"
                />
              );
            })}
          </svg>
          {tables.map(({ name, color, columns, left, top, width }) => (
            <SchemaTableCard
              key={name}
              tableName={name}
              color={color}
              columns={columns}
              className="absolute"
              style={{ left, top, width }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
