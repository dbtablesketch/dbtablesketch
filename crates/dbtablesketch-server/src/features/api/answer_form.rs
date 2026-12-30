//! Which form of a schema a request wants: JSON or Markdown (AP-04.3), in full or in short (AP-04.4).

use std::borrow::Cow;

use axum::extract::Query;
use axum::extract::rejection::QueryRejection;
use axum::http::HeaderMap;
use axum::http::header::ACCEPT;
use dbtablesketch_core::export::SchemaLevel;
use serde::Deserialize;

use crate::error::{AppError, FieldError};

const FORMAT_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("format"),
    code: "format_invalid",
    message: "Give json or markdown.",
};

/// What another `level` answers with, at `/mcp` too.
pub const LEVEL_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("level"),
    code: "level_invalid",
    message: "Give simple or detailed.",
};

/// What a query that cannot be read at all answers with, one that gives a field twice for example.
const QUERY_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("query"),
    code: "query_invalid",
    message: "Give format and level once each.",
};

/// The query of a schema, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct SchemaQuery {
    /// The form of the answer, whatever `Accept` says.
    pub format: Option<String>,
    /// How much of the schema to answer.
    pub level: Option<String>,
}

/// How a schema is written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SchemaFormat {
    /// The names in fields, in the envelope of `/v1`.
    Json,
    /// Markdown for AI (EX-10), as the app exports it.
    Markdown,
}

impl SchemaFormat {
    fn from_name(name: &str) -> Option<Self> {
        match name {
            "json" => Some(Self::Json),
            "markdown" => Some(Self::Markdown),
            _ => None,
        }
    }

    /// The name `?format=` has for it.
    pub fn name(self) -> &'static str {
        match self {
            Self::Json => "json",
            Self::Markdown => "markdown",
        }
    }

    /// Markdown when the `Accept` headers want it more than JSON. A type that is named counts for more
    /// than one under a `*` of the same weight, and JSON is the answer when neither is wanted more, or
    /// at all.
    fn from_accept(headers: &HeaderMap) -> Self {
        let markdown = accepted_weight(headers, "text", "markdown");
        if markdown.weight > 0.0 && markdown > accepted_weight(headers, "application", "json") {
            Self::Markdown
        } else {
            Self::Json
        }
    }
}

/// The name `?level=` and the export's option have for a level.
pub fn level_name(level: SchemaLevel) -> &'static str {
    match level {
        SchemaLevel::Simple => "simple",
        SchemaLevel::Detailed => "detailed",
    }
}

/// The form of one answer.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct AnswerForm {
    /// How the schema is written.
    pub format: SchemaFormat,
    /// How much of it.
    pub level: SchemaLevel,
}

impl AnswerForm {
    /// The form a request wants: `format` goes before `Accept`, and without either it is JSON; without
    /// `level` it is the schema in full. 422 `invalid_fields` names each parameter with another value.
    pub fn read(
        query: Result<Query<SchemaQuery>, QueryRejection>,
        headers: &HeaderMap,
    ) -> Result<Self, AppError> {
        let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
        let format = match query.format.as_deref() {
            None => Some(SchemaFormat::from_accept(headers)),
            Some(name) => SchemaFormat::from_name(name),
        };
        let level = match query.level.as_deref() {
            None => Some(SchemaLevel::Detailed),
            Some(name) => SchemaLevel::from_name(name),
        };
        if let (Some(format), Some(level)) = (format, level) {
            return Ok(Self { format, level });
        }
        let format_error = format.is_none().then_some(FORMAT_INVALID);
        let level_error = level.is_none().then_some(LEVEL_INVALID);
        let field_errors = format_error.into_iter().chain(level_error).collect();
        Err(AppError::InvalidFields(field_errors))
    }
}

/// How exactly a part of `Accept` names a type: `*/*`, `text/*`, `text/markdown`.
#[derive(Clone, Copy, Debug, Default, PartialEq, PartialOrd)]
enum Exactness {
    #[default]
    Anything,
    MainType,
    WholeType,
}

/// How much a request wants a type: its weight from 0 to 1, then how exactly it was named.
#[derive(Clone, Copy, Debug, Default, PartialEq, PartialOrd)]
struct AcceptedWeight {
    weight: f32,
    exactness: Exactness,
}

/// The weight of `<main_type>/<subtype>`, which the part that names it most exactly decides (RFC 9110,
/// 12.5.1); 0 when none does. Parts that cannot be read count for nothing.
fn accepted_weight(headers: &HeaderMap, main_type: &str, subtype: &str) -> AcceptedWeight {
    let mut found = AcceptedWeight::default();
    let texts = headers.get_all(ACCEPT).iter();
    let parts = texts
        .filter_map(|text| text.to_str().ok())
        .flat_map(|text| text.split(','));
    for part in parts {
        let mut pieces = part.split(';').map(str::trim);
        let Some((part_main_type, part_subtype)) =
            pieces.next().and_then(|name| name.split_once('/'))
        else {
            continue;
        };
        let is_main_type = part_main_type.eq_ignore_ascii_case(main_type);
        let exactness = match (part_main_type, part_subtype) {
            ("*", "*") => Exactness::Anything,
            (_, "*") if is_main_type => Exactness::MainType,
            _ if is_main_type && part_subtype.eq_ignore_ascii_case(subtype) => Exactness::WholeType,
            _ => continue,
        };
        let Some(weight) = weight_of(pieces) else {
            continue;
        };
        if exactness > found.exactness || (exactness == found.exactness && weight > found.weight) {
            found = AcceptedWeight { weight, exactness };
        }
    }
    found
}

/// The weight among a part's parameters, 1 without `q`; `None` for one that is no number from 0 to 1.
fn weight_of<'part>(parameters: impl Iterator<Item = &'part str>) -> Option<f32> {
    let weight_text = parameters
        .filter_map(|parameter| parameter.split_once('='))
        .find(|(name, _)| name.trim().eq_ignore_ascii_case("q"))
        .map(|(_, value)| value.trim());
    let Some(weight_text) = weight_text else {
        return Some(1.0);
    };
    let weight: f32 = weight_text.parse().ok()?;
    (0.0..=1.0).contains(&weight).then_some(weight)
}

#[cfg(test)]
mod tests {
    use axum::http::HeaderValue;

    use super::*;

    fn format_for(accept_texts: &[&'static str]) -> SchemaFormat {
        let mut headers = HeaderMap::new();
        for text in accept_texts {
            headers.append(ACCEPT, HeaderValue::from_static(text));
        }
        SchemaFormat::from_accept(&headers)
    }

    // AC: AP-04.3
    #[test]
    fn ap_04_3_accept_chooses_markdown_only_when_it_is_wanted_more() {
        for accept_texts in [
            &["text/markdown"][..],
            &["Text/Markdown; charset=utf-8"],
            &["text/*"],
            &["text/markdown, */*"],
            &["text/html, text/markdown;q=0.9, */*;q=0.1"],
            &["application/json;q=0.5, text/markdown;q=0.8"],
            &["application/json; Q=0.2", "text/markdown; q=0.3"],
            &["*/*, application/json;q=0"],
        ] {
            assert_eq!(
                format_for(accept_texts),
                SchemaFormat::Markdown,
                "{accept_texts:?}"
            );
        }
        for accept_texts in [
            &[][..],
            &[""],
            &["*/*"],
            &["application/json"],
            &["application/json, text/markdown"],
            &["text/markdown;q=0.5, application/json"],
            &["text/markdown;q=0.5, */*"],
            &["text/markdown;q=0"],
            &["text/markdown;q=0, text/*"],
            &["text/markdown;q=much"],
            &["text/markdown;q=NaN"],
            &["text/markdown;q=2"],
            &["text/html"],
            &["image/png, markdown"],
        ] {
            assert_eq!(
                format_for(accept_texts),
                SchemaFormat::Json,
                "{accept_texts:?}"
            );
        }
    }
}
