//! The column types of a dialect as a text for an agent (MC-03.5): the fields that
//! `GET /v1/data-types` answers (AP-08.1), one type a line. The option `dialect_types` of Markdown
//! for AI asks for it in place of the diagram.

use serde::Serialize;
use serde_json::{Map, Value};

use crate::file_format::javascript_number_text;
use crate::model::Dialect;
use crate::protocol::{CoreFailure, ErrorCode};
use crate::type_catalog::{CatalogType, TypeParam, catalog_types, takes_any_type_name};

/// The option `dialect_types`: a dialect's name, or nothing.
pub(super) fn dialect_types_option(
    options: &Map<String, Value>,
) -> Result<Option<Dialect>, CoreFailure> {
    match options.get("dialect_types") {
        None | Some(Value::Null) => Ok(None),
        Some(name) => serde_json::from_value(name.clone()).map(Some).map_err(|_| {
            CoreFailure::new(
                ErrorCode::InvalidRequest,
                "dialect_types must be mysql, mariadb, postgresql, sqlserver or sqlite",
            )
        }),
    }
}

/// The name a family or a setting has in JSON.
fn wire_name(value: impl Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(Value::String(name)) => name,
        _ => String::new(),
    }
}

fn param_text(param: &TypeParam) -> String {
    let mut facts = Vec::new();
    if param.required {
        facts.push("required".to_owned());
    }
    if let Some(default) = param.default {
        facts.push(format!("default {}", javascript_number_text(default)));
    }
    if !param.words.is_empty() {
        facts.push(format!("or {}", param.words.join(", ")));
    }
    if facts.is_empty() {
        param.name.to_owned()
    } else {
        format!("{} ({})", param.name, facts.join(", "))
    }
}

fn type_line(catalog_type: &CatalogType) -> String {
    let params: Vec<String> = catalog_type.params.iter().map(param_text).collect();
    let supports: Vec<String> = catalog_type.supports.iter().map(wire_name).collect();
    let mut facts = vec![format!("family {}", wire_name(catalog_type.family))];
    for (label, values) in [
        ("aliases", catalog_type.aliases.join(", ")),
        ("params", params.join(", ")),
        ("supports", supports.join(", ")),
    ] {
        if !values.is_empty() {
            facts.push(format!("{label} {values}"));
        }
    }
    format!(
        "- {}: {}. {}",
        catalog_type.name,
        catalog_type.description,
        facts.join("; ")
    )
}

/// The dialect's column types, those of the editor's list and in its order.
pub fn dialect_types_text(dialect: Dialect) -> String {
    let name = dialect.display_name();
    let any_name = if takes_any_type_name(dialect) {
        format!(" {name} takes any other name too.")
    } else {
        String::new()
    };
    let lines: Vec<String> = catalog_types(dialect).iter().map(type_line).collect();
    format!(
        "The column types of {name}, one a line. Write a type by its name; params go into the type's params, and supports are the column settings it takes.{any_name}\n\n{}\n",
        lines.join("\n")
    )
}
