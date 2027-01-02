//! Sample rows leave the numbers of a counting column to the counter. Where the database does not
//! count in that column, the rows need the numbers themselves (DR-08.7; `counted-values.ts` in the
//! TypeScript core).

use crate::model::{Column, Identity, RecordValue, Records};

/// Adds the numbers of each counter that is lost to the rows, in a column that needs a value.
pub(crate) fn add_counted_values(records: &mut Records, lost_counters: &[(&Column, Identity)]) {
    for (column, Identity { seed, increment }) in lost_counters {
        if column.nullable || column.default.is_some() || records.columns.contains(&column.id) {
            continue;
        }
        records.columns.push(column.id.clone());
        let mut number = *seed;
        for row in &mut records.rows {
            row.push(RecordValue::Number(number));
            number += increment;
        }
    }
}
