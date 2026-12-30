// The releases as a git graph, newest on top: stable releases are on main, and betas on a branch
// that leaves main after a stable release and goes back into it with the next one. Pure logic.

export type GraphLane = "main" | "beta";

export type GraphRow = {
  /** The line this release has its node on. */
  lane: GraphLane;
  /** Whether main is still ahead of its newest stable release here, so nothing is on it yet. */
  isMainToCome: boolean;
  /** At the foot of a stable release: the betas before it come back into main. */
  hasMerge: boolean;
  /** At the foot of the first beta: where the branch leaves main. */
  hasFork: boolean;
};

/** What the graph draws beside each release, for releases that are sorted newest first. */
export function releaseGraphRows(
  releases: readonly { channel?: "beta" | "stable" }[],
  /** Whether more releases follow that are not shown, so the last line goes on. */
  hasOlder: boolean,
): GraphRow[] {
  const lanes = releases.map((release): GraphLane =>
    release.channel === "stable" ? "main" : "beta",
  );
  const newestStableIndex = lanes.indexOf("main");
  return lanes.map((lane, index) => {
    const nextLane = lanes[index + 1];
    const isLast = nextLane === undefined;
    return {
      lane,
      isMainToCome: newestStableIndex === -1 || index < newestStableIndex,
      hasMerge: lane === "main" && nextLane === "beta",
      hasFork: lane === "beta" && (isLast ? !hasOlder : nextLane === "main"),
    };
  });
}
