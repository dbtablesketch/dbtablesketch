// Sample rows leave the numbers of a counting column to the counter. Where the database does not count
// in that column, the rows need the numbers themselves (DR-08.7). The Rust core does the same
// (crates/dbtablesketch-core/src/export/counted_values.rs).
import type { Column, Records } from "@dbtablesketch/core-protocol";

/** What a counter starts with and how far it goes each time. */
export type Counting = { seed: number; increment: number };

/** The rows with the numbers of each counter that is lost, in a column that needs a value. */
export function withCountedValues(
  records: Records,
  lostCounters: readonly (readonly [Column, Counting])[],
): Records {
  const needed = lostCounters.filter(
    ([{ id, nullable, default: value }]) =>
      !nullable && value === null && !records.columns.includes(id),
  );
  if (needed.length === 0) {
    return records;
  }
  return {
    columns: [...records.columns, ...needed.map(([{ id }]) => id)],
    rows: records.rows.map((row, position) => [
      ...row,
      ...needed.map(([, { seed, increment }]) => seed + increment * position),
    ]),
  };
}
