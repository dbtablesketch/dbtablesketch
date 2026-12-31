//! The places on the canvas after a merge. They never ask: `mine` stays where both sides moved
//! something, as live editing tells nobody about layout (D26).

use serde_json::{Map, Value};

use super::differences::is_same;
use super::merge_documents::field_names;
use super::three_documents::{Sides, sides_of};
use crate::tools::{objects_of, positions_by_id};

/// The layout section for the merged schema section.
pub(super) fn merged_places(sides: Sides<'_>, merged_schema: &Value) -> Value {
    let [_, mine, other] = sides;
    let mut layout = mine["layout"].clone();
    for (list_name, places) in layout.as_object_mut().into_iter().flatten() {
        let Value::Object(places) = places else {
            continue;
        };
        let ids_in = |schema: &Value| positions_by_id(objects_of(&schema[list_name.as_str()]));
        let ids_of_mine = ids_in(&mine["schema"]);
        let ids_of_other = ids_in(&other["schema"]);
        let merged_ids = ids_in(merged_schema);
        places.retain(|id, _| merged_ids.contains_key(id) || !ids_of_mine.contains_key(id));
        let places_of_sides = sides_of(sides_of(sides, "layout"), list_name);
        for id in merged_ids
            .keys()
            .filter(|id| ids_of_other.contains_key(*id))
        {
            let place = if ids_of_mine.contains_key(id) {
                merge_place(sides_of(places_of_sides, id))
            } else {
                places_of_sides[2][id.as_str()]
                    .as_object()
                    .cloned()
                    .unwrap_or_default()
            };
            // A line that nobody bent has no place.
            if place.is_empty() {
                places.remove(id);
            } else {
                places.insert(id.clone(), Value::Object(place));
            }
        }
    }
    layout
}

/// Takes the fields that only the other changed. Two belong together: half of a move would put the
/// object where nobody did, and a line has a bend or a route, never both.
fn merge_place(sides: Sides<'_>) -> Map<String, Value> {
    let mut merged = sides[1].as_object().cloned().unwrap_or_default();
    for field in field_names(sides) {
        let partner = match field.as_str() {
            "x" => "y",
            "y" => "x",
            "bend" => "route",
            "route" => "bend",
            field => field,
        };
        let is_mine_changed = [field.as_str(), partner].into_iter().any(|field| {
            let [base, mine, _] = sides_of(sides, field);
            !is_same(mine, base)
        });
        let [base, _, other] = sides_of(sides, field);
        if is_mine_changed || is_same(other, base) {
            continue;
        }
        if other.is_null() {
            merged.remove(field);
        } else {
            merged.insert(field.clone(), other.clone());
        }
    }
    merged
}
