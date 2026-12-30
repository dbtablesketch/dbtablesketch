// The changelog drawn as a git graph (lib/changelog/release-graph-rows.ts): main on the left with
// the stable releases, the beta branch beside it, and a short line to each kind of change.
// Decorative; the headings and the legend say the same.
import type { GraphLane, GraphRow } from "@/lib/changelog/release-graph-rows";
import { cn } from "@/lib/utils";

/**
 * Where main (`--main`), the beta branch (`--beta`) and the content beside them (`--inset`) are,
 * from the left edge of the graph. Set on the element around all releases.
 */
export const graphClassName =
  "[--beta:1.5rem] [--inset:2.75rem] [--main:0.5rem] sm:[--beta:2.375rem] sm:[--inset:4.25rem] sm:[--main:0.875rem]";

const laneStyles = {
  main: {
    left: "left-(--main)",
    line: "bg-blueprint/50",
    node: "border-blueprint",
    filled: "bg-blueprint",
  },
  beta: { left: "left-(--beta)", line: "bg-key/50", node: "border-key", filled: "bg-key" },
} satisfies Record<GraphLane, Record<string, string>>;

/** What the two lines are; shown once, over the graph. */
export function GraphLegend({ hasStable }: { hasStable: boolean }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-fd-muted-foreground">
      <li className="flex items-center gap-2">
        <span className="size-2.5 rounded-full border-2 border-blueprint" />
        <span>
          <span className="font-mono text-fd-foreground">main</span>{" "}
          {hasStable ? "stable releases" : "the first stable release is still to come"}
        </span>
      </li>
      <li className="flex items-center gap-2">
        <span className="size-2.5 rounded-full border-2 border-key" />
        <span>
          <span className="font-mono text-fd-foreground">beta</span> what is on its way there
        </span>
      </li>
    </ul>
  );
}

/** Both lines beside one release, with the place where the branch leaves main or comes back. */
export function GraphLines({
  row,
  isFirst,
  isLast,
}: {
  row: GraphRow;
  isFirst: boolean;
  isLast: boolean;
}) {
  const isEnd = isLast && !row.hasMerge;
  return (
    <span aria-hidden="true">
      <span
        className={cn(
          "absolute bottom-0 left-(--main) -translate-x-1/2",
          isFirst && row.lane === "main" ? "top-10" : "top-0",
          row.isMainToCome
            ? "border-l-2 border-dashed border-blueprint/35"
            : cn("w-0.5", laneStyles.main.line),
        )}
      />
      {row.lane === "beta" && (
        <span
          className={cn(
            "absolute left-(--beta) w-0.5 -translate-x-1/2",
            laneStyles.beta.line,
            isFirst ? "top-10" : "top-0",
            row.hasFork ? "bottom-10" : "bottom-0",
          )}
        />
      )}
      {(row.hasFork || row.hasMerge) && (
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          fill="none"
          className="absolute bottom-0 left-(--main) h-10 w-[calc(var(--beta)-var(--main))] overflow-visible text-key/50"
        >
          <path
            d={row.hasFork ? "M100 0 C100 60, 0 40, 0 100" : "M0 0 C0 60, 100 40, 100 100"}
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {isEnd && row.hasFork && (
        <span className="absolute bottom-0 left-(--main) size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-blueprint/60" />
      )}
    </span>
  );
}

/** A release's node on its line, filled for the newest one; the header around it places it. */
export function ReleaseNode({ lane, isNewest }: { lane: GraphLane; isNewest: boolean }) {
  const { node, filled } = laneStyles[lane];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px]",
        lane === "main"
          ? "left-[calc(var(--main)-var(--inset))]"
          : "left-[calc(var(--beta)-var(--inset))]",
        node,
        isNewest ? filled : "bg-fd-background",
      )}
    />
  );
}

/** A quiet line from the release's own line to the head of a card, with a node in its tint. */
export function GroupBranch({ lane }: { lane: GraphLane }) {
  return (
    <span aria-hidden="true">
      <svg
        viewBox="0 0 36 44"
        preserveAspectRatio="none"
        fill="none"
        className={cn(
          "absolute -top-4 h-11 text-fd-border",
          lane === "main"
            ? "left-[calc(var(--main)-var(--inset))] w-[calc(var(--inset)-var(--main))]"
            : "left-[calc(var(--beta)-var(--inset))] w-[calc(var(--inset)-var(--beta))]",
        )}
      >
        <path
          d="M0 0 C0 30, 8 43, 36 43"
          stroke="currentColor"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="absolute top-[27px] left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-(--tint) ring-4 ring-fd-background" />
    </span>
  );
}

/** The end of the graph while there are older releases: the last line goes on to an open node. */
export function GraphContinues({ lane, isMainToCome }: { lane: GraphLane; isMainToCome: boolean }) {
  const { left, node } = laneStyles[lane];
  return (
    <span aria-hidden="true">
      <span
        className={cn(
          "absolute top-0 h-1/2 -translate-x-1/2 border-l-2 border-dashed opacity-60",
          left,
          node,
        )}
      />
      <span
        className={cn(
          "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed bg-fd-background",
          left,
          node,
        )}
      />
      {lane === "beta" && (
        <span
          className={cn(
            "absolute inset-y-0 left-(--main) -translate-x-1/2 border-l-2 border-blueprint/35",
            isMainToCome && "border-dashed",
          )}
        />
      )}
    </span>
  );
}
