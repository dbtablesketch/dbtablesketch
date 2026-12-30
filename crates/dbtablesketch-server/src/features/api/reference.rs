//! What a program needs to write input the server takes (AP-08): the column types of each dialect and
//! the format of a patch. Both are the same for everybody with a token.

use std::borrow::Cow;

use axum::extract::Query;
use axum::extract::rejection::QueryRejection;
use axum::http::HeaderMap;
use axum::http::header::CONTENT_TYPE;
use axum::response::{IntoResponse, Response};
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_core::model::Dialect;
use dbtablesketch_core::type_catalog::{
    CatalogType, TypeAttribute, TypeFamily, TypeParam, catalog_types,
};
use serde::{Deserialize, Serialize};

use super::dto::DataBody;
use super::entity_tags::{entity_tag, not_modified, tagged};
use super::route_rules::{DATA_TYPES_PATH, SCHEMA_PATCH_CONTRACT_PATH};
use crate::error::{AppError, FieldError};

/// The published format of a patch (AL-03), as the repository has it.
pub const SCHEMA_PATCH_CONTRACT: &str =
    include_str!("../../../../../packages/core-protocol/schema-patch-contract.json");

/// What a dialect that is none answers with.
pub(crate) const DIALECT_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("dialect"),
    code: "dialect_invalid",
    message: "Give mysql, mariadb, postgresql, sqlserver or sqlite.",
};

/// What a query that cannot be read at all answers with, one that gives the dialect twice for example.
const QUERY_INVALID: FieldError = FieldError {
    field: Cow::Borrowed("query"),
    code: "query_invalid",
    message: "Give dialect once: mysql, mariadb, postgresql, sqlserver or sqlite.",
};

/// The query of the column types, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct DataTypesQuery {
    /// Whose types to answer.
    pub dialect: Option<String>,
}

impl DataTypesQuery {
    /// The dialect a query names; 422 `invalid_fields` without one, and for a name that is none.
    fn read(query: Result<Query<Self>, QueryRejection>) -> Result<Dialect, AppError> {
        let Query(query) = query.map_err(|_| AppError::InvalidFields(vec![QUERY_INVALID]))?;
        query
            .dialect
            .and_then(|name| serde_json::from_value(name.into()).ok())
            .ok_or_else(|| AppError::InvalidFields(vec![DIALECT_INVALID]))
    }
}

/// The column types of a dialect (AP-08.1).
#[derive(Debug, Serialize)]
struct DataTypesBody {
    dialect: Dialect,
    types: Vec<DataTypeBody>,
}

#[derive(Debug, Serialize)]
struct DataTypeBody {
    name: &'static str,
    aliases: &'static [&'static str],
    family: TypeFamily,
    params: Vec<DataTypeParamBody>,
    supports: &'static [TypeAttribute],
    description: &'static str,
}

#[derive(Debug, Serialize)]
struct DataTypeParamBody {
    name: &'static str,
    required: bool,
    default: Option<f64>,
    words: &'static [&'static str],
}

impl From<&CatalogType> for DataTypeBody {
    fn from(catalog_type: &CatalogType) -> Self {
        Self {
            name: catalog_type.name,
            aliases: catalog_type.aliases,
            family: catalog_type.family,
            params: catalog_type.params.iter().map(Into::into).collect(),
            supports: catalog_type.supports,
            description: catalog_type.description,
        }
    }
}

impl From<&TypeParam> for DataTypeParamBody {
    fn from(param: &TypeParam) -> Self {
        Self {
            name: param.name,
            required: param.required,
            default: param.default,
            words: param.words,
        }
    }
}

/// `GET /v1/data-types?dialect=` (AP-08.1): 200 with the dialect's column types, those of the editor's
/// list and in its order; 304 to a tag that fits; 422 `invalid_fields` without a dialect the app has.
pub async fn read_data_types(
    query: Result<Query<DataTypesQuery>, QueryRejection>,
    headers: HeaderMap,
) -> Result<Response, AppError> {
    let dialect = DataTypesQuery::read(query)?;
    let types = catalog_types(dialect).iter().map(Into::into).collect();
    let data = DataTypesBody { dialect, types };
    let answer = write_compact_json(&DataBody { data });
    Ok(json_unless_held(&headers, DATA_TYPES_PATH, answer))
}

/// `GET /v1/schema-patch-contract` (AP-08.3): 200 with the bytes of the published contract, without an
/// envelope; 304 to a tag that fits.
pub async fn read_schema_patch_contract(headers: HeaderMap) -> Response {
    json_unless_held(&headers, SCHEMA_PATCH_CONTRACT_PATH, SCHEMA_PATCH_CONTRACT)
}

/// 200 with this JSON text and the tag made from it, or 304 when the request holds the tag.
pub fn json_unless_held(
    request_headers: &HeaderMap,
    route_path: &str,
    answer: impl AsRef<str> + IntoResponse,
) -> Response {
    let entity_tag = entity_tag(&[route_path, answer.as_ref()]);
    not_modified(request_headers, &entity_tag)
        .unwrap_or_else(|| tagged(&entity_tag, ([(CONTENT_TYPE, "application/json")], answer)))
}
