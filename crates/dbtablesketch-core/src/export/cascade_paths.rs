//! SQL Server lets a change reach a table in one way only (error 1785): the foreign keys whose
//! actions change rows make no circle and no second way between two tables (DR-08.7;
//! `cascade-paths.ts` in the TypeScript core).

use std::collections::{HashMap, HashSet};

/// The tables that changes in one table lead to, with the ways that are kept.
#[derive(Default)]
pub(super) struct CascadePaths<'id> {
    /// The table itself and all that a change in it reaches.
    reached_by_table: HashMap<&'id str, HashSet<&'id str>>,
}

impl<'id> CascadePaths<'id> {
    fn reached_from(&self, table_id: &'id str) -> HashSet<&'id str> {
        self.reached_by_table
            .get(table_id)
            .cloned()
            .unwrap_or_else(|| HashSet::from([table_id]))
    }

    /// Keeps the way from a table to the one whose rows follow it; false when it would be a second
    /// one.
    pub(super) fn add(&mut self, from: &'id str, to: &'id str) -> bool {
        let reached = self.reached_from(to);
        if reached.contains(from) {
            return false;
        }
        let mut sources = HashSet::from([from]);
        sources.extend(
            self.reached_by_table
                .iter()
                .filter(|(_, others)| others.contains(from))
                .map(|(table_id, _)| *table_id),
        );
        let is_second_way = sources
            .iter()
            .any(|&source| !self.reached_from(source).is_disjoint(&reached));
        if is_second_way {
            return false;
        }
        for source in sources {
            let mut all_reached = self.reached_from(source);
            all_reached.extend(&reached);
            self.reached_by_table.insert(source, all_reached);
        }
        true
    }
}

#[cfg(test)]
mod tests {
    use super::CascadePaths;

    /// The cases of `cascade-paths.test.ts`.
    // AC: DR-08.7
    #[test]
    fn a_change_reaches_a_table_in_one_way_only() {
        let cases: [(&[(&str, &str)], &[bool]); 6] = [
            (&[("posts", "posts")], &[false]),
            (&[("users", "posts"), ("users", "posts")], &[true, false]),
            (
                &[
                    ("projects", "tasks"),
                    ("projects", "labels"),
                    ("tasks", "task_labels"),
                    ("labels", "task_labels"),
                ],
                &[true, true, true, false],
            ),
            (&[("a", "b"), ("b", "c"), ("c", "a")], &[true, true, false]),
            (
                &[
                    ("users", "comments"),
                    ("posts", "comments"),
                    ("comments", "likes"),
                ],
                &[true, true, true],
            ),
            (&[("b", "d"), ("a", "b"), ("a", "d")], &[true, true, false]),
        ];
        for (ways, kept) in cases {
            let mut paths = CascadePaths::default();
            let taken: Vec<bool> = ways.iter().map(|&(from, to)| paths.add(from, to)).collect();
            assert_eq!(taken, kept, "{ways:?}");
        }
    }
}
