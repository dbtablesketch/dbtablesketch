//! A column type as people read it, in the design preview's form: `char(36)`, `decimal(19,2)`,
//! `text[]`, an enum's name (`column-type-text.ts` in the TypeScript core). The dialect switch's
//! report uses it, and later the `unknown_type` warning.

use std::collections::HashMap;

use serde_json::json;

use crate::model::{ColumnType, Id, TypeParameter};
use crate::protocol::javascript_text;

/// The most `[]` a type's text has. The file format has no bound for a type's dimensions, and the text
/// of a very large number would take all the memory.
const MOST_ARRAY_DIMENSIONS: u32 = 100;

/// `[]` once per array dimension, at most [`MOST_ARRAY_DIMENSIONS`] times.
pub fn array_suffix(array_dims: u32) -> String {
    "[]".repeat(array_dims.min(MOST_ARRAY_DIMENSIONS) as usize)
}

/// A type parameter as JavaScript writes it (`36`, not `36.0`).
pub fn type_parameter_text(parameter: &TypeParameter) -> String {
    match parameter {
        TypeParameter::Number(number) => javascript_text(Some(&json!(number))),
        TypeParameter::Text(text) => text.clone(),
    }
}

/// The type's text; a named enum reads as its name, looked up in `enum_names`.
pub fn column_type_text(column_type: &ColumnType, enum_names: &HashMap<Id, String>) -> String {
    match column_type {
        ColumnType::NamedEnum {
            enum_id,
            array_dims,
        } => {
            let name = enum_names.get(enum_id).map_or("enum", String::as_str);
            format!("{name}{}", array_suffix(*array_dims))
        }
        ColumnType::Named {
            name,
            params,
            array_dims,
            ..
        } => {
            let params_text = if params.is_empty() {
                String::new()
            } else {
                let texts: Vec<String> = params.iter().map(type_parameter_text).collect();
                format!("({})", texts.join(","))
            };
            format!("{name}{params_text}{}", array_suffix(*array_dims))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_types_as_the_design_preview_does() {
        let enum_names = HashMap::from([("e-1".to_string(), "status".to_string())]);
        let decimal = ColumnType::Named {
            name: "decimal".to_string(),
            params: vec![TypeParameter::Number(19.0), TypeParameter::Number(2.0)],
            array_dims: 0,
            values: None,
        };
        assert_eq!(column_type_text(&decimal, &enum_names), "decimal(19,2)");
        let statuses = ColumnType::NamedEnum {
            enum_id: "e-1".to_string(),
            array_dims: 1,
        };
        assert_eq!(column_type_text(&statuses, &enum_names), "status[]");
        let unknown_enum = ColumnType::NamedEnum {
            enum_id: "e-2".to_string(),
            array_dims: 0,
        };
        assert_eq!(column_type_text(&unknown_enum, &enum_names), "enum");
    }

    #[test]
    fn a_type_of_very_many_dimensions_has_a_short_text() {
        assert_eq!(array_suffix(0), "");
        assert_eq!(array_suffix(100), "[]".repeat(100));
        assert_eq!(array_suffix(u32::MAX), array_suffix(100));
    }
}
