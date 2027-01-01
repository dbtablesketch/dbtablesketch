// SQL Server lets a change reach a table in one way only (error 1785): the foreign keys whose actions
// change rows make no circle and no second way between two tables. The Rust core does the same
// (crates/dbtablesketch-core/src/export/cascade_paths.rs).
import type { Id } from "@dbtablesketch/core-protocol";

/** The tables that changes in one table lead to, with the ways that are kept. */
export class CascadePaths {
  private readonly reachedByTable = new Map<Id, Set<Id>>();

  /** The table and all that a change in it reaches. */
  private reachedFrom(tableId: Id): Set<Id> {
    return this.reachedByTable.get(tableId) ?? new Set([tableId]);
  }

  /** Keeps the way from a table to the one whose rows follow it; false when it would be a second one. */
  add(from: Id, to: Id): boolean {
    const reached = this.reachedFrom(to);
    if (reached.has(from)) {
      return false;
    }
    const sources = new Set([from]);
    for (const [tableId, others] of this.reachedByTable) {
      if (others.has(from)) {
        sources.add(tableId);
      }
    }
    const isSecondWay = [...sources].some((source) =>
      [...reached].some((tableId) => this.reachedFrom(source).has(tableId)),
    );
    if (isSecondWay) {
      return false;
    }
    for (const source of sources) {
      this.reachedByTable.set(source, new Set([...this.reachedFrom(source), ...reached]));
    }
    return true;
  }
}
