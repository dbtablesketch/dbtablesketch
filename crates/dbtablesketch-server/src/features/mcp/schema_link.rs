//! The link that holds a schema and opens it as a diagram (PG-04, MC-02): `<app>/?driver=pgsql#ddl=...`. What
//! stands behind the `#` reaches no server when the link is opened.

use std::borrow::Cow;

use dbtablesketch_core::model::Dialect;
use serde_json::json;

use crate::error::AppError;
use crate::features::auth::guards::percent_encoded;
use crate::features::diagram_making::DiagramInput;

/// The most characters of a link a tool gives. The app opens longer ones, but an answer has at most
/// [`LONGEST_AGENT_TEXT`](dbtablesketch_core::export::LONGEST_AGENT_TEXT) with what is said around the link,
/// and part of a link opens nothing.
pub const LONGEST_LINK: usize = 47_000;

/// What stands before the name of the database.
const DRIVER_PARAMETER: &str = "?driver=";

/// A link that waits for the database it names, which is known once the schema has been read.
#[derive(Debug)]
pub struct SchemaLink {
    /// Up to the name of the database.
    start: String,
    /// The `#` and all behind it.
    hash: String,
}

impl SchemaLink {
    /// The link on this start page to what the input holds; 413 `link_too_long` when no database could make
    /// it short enough, which is known before anything of the input is read.
    pub fn new(start_page: &str, input: &DiagramInput) -> Result<Self, AppError> {
        let (key, text) = match input {
            DiagramInput::Sql(text) => ("ddl", Cow::Borrowed(text.as_str())),
            DiagramInput::Dbml(text) => ("dbml", Cow::Borrowed(text.as_str())),
            DiagramInput::Patch(operations) => (
                "patch",
                Cow::Owned(json!({ "ops": operations }).to_string()),
            ),
            DiagramInput::Document(_) => {
                return Err(AppError::internal("no tool makes a link of a document"));
            }
        };
        // Every character takes at least one, so a text of megabytes is not encoded first.
        if text.len() > LONGEST_LINK {
            return Err(AppError::LinkTooLong);
        }
        let link = Self {
            start: format!("{start_page}{DRIVER_PARAMETER}"),
            hash: format!("#{key}={}", percent_encoded(&text)),
        };
        link.with_driver("").map(|_| link)
    }

    /// The whole link, for this database.
    pub fn for_dialect(&self, dialect: Dialect) -> Result<String, AppError> {
        self.with_driver(driver_of(dialect))
    }

    fn with_driver(&self, driver: &str) -> Result<String, AppError> {
        let Self { start, hash } = self;
        let address = format!("{start}{driver}{hash}");
        if address.chars().count() > LONGEST_LINK {
            return Err(AppError::LinkTooLong);
        }
        Ok(address)
    }
}

/// The `?driver=` value of the dialect (DB-05.1), as the app has it in
/// `packages/core-protocol/src/link-prompts/link-rules.ts`.
fn driver_of(dialect: Dialect) -> &'static str {
    match dialect {
        Dialect::Mysql => "mysql",
        Dialect::Mariadb => "mariadb",
        Dialect::Postgresql => "pgsql",
        Dialect::Sqlserver => "sqlsrv",
        Dialect::Sqlite => "sqlite",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn link_of(input: &DiagramInput, dialect: Dialect) -> Result<String, AppError> {
        SchemaLink::new("https://diagrams.example.com/", input)?.for_dialect(dialect)
    }

    // AC: MC-02.1, MC-02.2
    #[test]
    fn mc_02_2_every_character_but_the_plain_ones_is_encoded() {
        let sql = DiagramInput::Sql("-- a_b-c.d~e ()'*&#+%\n😀".to_owned());
        assert_eq!(
            link_of(&sql, Dialect::Postgresql).expect("a link"),
            "https://diagrams.example.com/?driver=pgsql#ddl=--%20a_b-c.d~e%20%28%29%27%2A%26%23%2B%25%0A%F0%9F%98%80"
        );
        let patch = DiagramInput::Patch(vec![json!({ "op": "x" })]);
        assert_eq!(
            link_of(&patch, Dialect::Sqlite).expect("a link"),
            "https://diagrams.example.com/?driver=sqlite#patch=%7B%22ops%22%3A%5B%7B%22op%22%3A%22x%22%7D%5D%7D"
        );
    }

    // AC: MC-02.3
    #[test]
    fn mc_02_3_the_length_is_the_one_of_the_whole_link() {
        let frame = link_of(&DiagramInput::Dbml(String::new()), Dialect::Mariadb)
            .expect("a link")
            .len();
        let dbml = |length: usize| DiagramInput::Dbml("a".repeat(length));
        let longest = LONGEST_LINK - frame;
        let link = link_of(&dbml(longest), Dialect::Mariadb).expect("a link");
        assert_eq!(link.len(), LONGEST_LINK);
        for too_long in [
            link_of(&dbml(longest + 1), Dialect::Mariadb),
            // Three characters each, once encoded.
            link_of(
                &DiagramInput::Dbml(" ".repeat(longest / 3 + 1)),
                Dialect::Mariadb,
            ),
            link_of(&dbml(10_000_000), Dialect::Mariadb),
        ] {
            assert!(matches!(too_long, Err(AppError::LinkTooLong)));
        }
    }
}
