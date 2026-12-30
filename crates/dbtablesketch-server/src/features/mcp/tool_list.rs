//! Which tools there are (MC-07.1): `mcp/tools.json` says what each one is, which the website's reference
//! reads too, and a type in `tools/` does what it says. Who sees which is decided here, by the scope of
//! the token alone (MC-07.2), and without a token by [`McpTool::for_anybody`] (MC-02.5).

use std::sync::{Arc, LazyLock};

use async_trait::async_trait;
use rmcp::model::{JsonObject, Tool, ToolAnnotations};
use serde::{Deserialize, Deserializer, de};

use super::arguments::Arguments;
use super::tool_answer::ToolFailure;
use crate::error::AppError;
use crate::features::api::token_bearer::TokenBearer;
use crate::features::api_tokens::api_token::ApiTokenScope;

/// The published list of the tools, as the repository has it.
pub const TOOLS_FILE: &str = include_str!("../../../mcp/tools.json");

static DEFINITIONS: LazyLock<Vec<ToolDefinition>> = LazyLock::new(|| {
    read_definitions(TOOLS_FILE).expect("mcp/tools.json has the form of a list of tools")
});

/// One tool as the file describes it.
#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ToolDefinition {
    /// The name an agent calls it by.
    pub name: String,
    /// The name a person reads.
    pub title: String,
    /// When to use it, and what it does not do.
    pub description: String,
    /// The lowest scope of a token that may call it.
    #[serde(deserialize_with = "read_scope")]
    pub scope: ApiTokenScope,
    /// What a program may expect of a call (MC-07.3).
    pub annotations: ToolAnnotations,
    /// The JSON Schema of its arguments.
    pub input_schema: Arc<JsonObject>,
    /// Every code its answer can begin with when `isError` is true.
    pub error_codes: Vec<String>,
}

impl ToolDefinition {
    /// The tool as `tools/list` gives it: the scope and the codes are not of the protocol.
    fn listed(&self) -> Tool {
        Tool::new(
            self.name.clone(),
            self.description.clone(),
            Arc::clone(&self.input_schema),
        )
        .with_title(self.title.clone())
        .with_annotations(self.annotations.clone())
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ToolsFile {
    tools: Vec<ToolDefinition>,
}

fn read_definitions(file_text: &str) -> serde_json::Result<Vec<ToolDefinition>> {
    serde_json::from_str::<ToolsFile>(file_text).map(|file| file.tools)
}

fn read_scope<'de, D: Deserializer<'de>>(deserializer: D) -> Result<ApiTokenScope, D::Error> {
    let text = String::deserialize(deserializer)?;
    ApiTokenScope::parse(&text).ok_or_else(|| de::Error::custom("a scope is read or read_write"))
}

/// The tools of the file, in its order. Panics when the file is broken, which no build of ours is: every
/// test that starts the server would fail.
pub fn tool_definitions() -> &'static [ToolDefinition] {
    &DEFINITIONS
}

/// Whom a call comes from.
#[derive(Clone, Debug)]
pub enum Caller {
    /// The person of a token.
    Bearer(TokenBearer),
    /// Somebody without a token, while the admin allows it.
    Anybody,
}

/// What a tool does. What it is stands in the file under the same name.
#[async_trait]
pub trait McpTool: Send + Sync {
    /// Its name in the file.
    fn name(&self) -> &'static str;

    /// The Markdown it answers this person with. It checks no scope: [`ToolList::call`] has.
    async fn answer(
        &self,
        bearer: TokenBearer,
        arguments: Arguments,
    ) -> Result<String, ToolFailure>;

    /// The tool for somebody without a token, `None` for one that needs to know whom it answers.
    fn for_anybody(&self) -> Option<&dyn ToolForAnybody> {
        None
    }
}

/// What a tool does for somebody without a token. It has no person to read or store anything as.
#[async_trait]
pub trait ToolForAnybody: Send + Sync {
    /// The Markdown it answers with.
    async fn answer_anybody(&self, arguments: Arguments) -> Result<String, ToolFailure>;
}

/// A tool with its place in the file.
struct OfferedTool {
    definition: ToolDefinition,
    tool: Arc<dyn McpTool>,
}

/// The tools the server offers. A clone is the same list.
#[derive(Clone)]
pub struct ToolList {
    offered: Arc<[OfferedTool]>,
}

impl ToolList {
    /// The tools that these definitions describe and that are there, in the order of the definitions. One
    /// that only one side has is not offered; `tests/mcp_tool_list.rs` finds it.
    pub fn new(definitions: &[ToolDefinition], tools: &[Arc<dyn McpTool>]) -> Self {
        let offered = definitions
            .iter()
            .filter_map(|definition| {
                let tool = tools.iter().find(|tool| tool.name() == definition.name)?;
                Some(OfferedTool {
                    definition: definition.clone(),
                    tool: Arc::clone(tool),
                })
            })
            .collect();
        Self { offered }
    }

    /// What this caller may call.
    pub fn listed_for(&self, caller: &Caller) -> Vec<Tool> {
        self.offered
            .iter()
            .filter(|offered| match caller {
                Caller::Bearer(bearer) => offered.definition.scope <= bearer.scope,
                Caller::Anybody => offered.tool.for_anybody().is_some(),
            })
            .map(|offered| offered.definition.listed())
            .collect()
    }

    /// Calls the tool with this name, `None` when there is none. One that the token's list does not have
    /// refuses before it looks at the arguments (MC-07.2). Without a token every tool that needs one is an
    /// unknown one (MC-02.5).
    pub async fn call(
        &self,
        name: &str,
        caller: Caller,
        arguments: JsonObject,
    ) -> Option<Result<String, ToolFailure>> {
        let offered = self
            .offered
            .iter()
            .find(|offered| offered.definition.name == name)?;
        let arguments = Arguments::new(arguments);
        let bearer = match caller {
            Caller::Bearer(bearer) => bearer,
            Caller::Anybody => {
                let tool = offered.tool.for_anybody()?;
                return Some(tool.answer_anybody(arguments).await);
            }
        };
        let needed_scope = offered.definition.scope;
        if bearer.scope < needed_scope {
            return Some(Err(AppError::InsufficientScope { needed_scope }.into()));
        }
        Some(offered.tool.answer(bearer, arguments).await)
    }
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;
    use crate::features::accounts::repository::User;

    /// Each answers with its name, and only `open` without a token too.
    struct NamedTool(&'static str);

    #[async_trait]
    impl McpTool for NamedTool {
        fn name(&self) -> &'static str {
            self.0
        }

        async fn answer(&self, _: TokenBearer, _: Arguments) -> Result<String, ToolFailure> {
            Ok(format!("{} ran", self.0))
        }

        fn for_anybody(&self) -> Option<&dyn ToolForAnybody> {
            (self.0 == "open").then_some(self)
        }
    }

    #[async_trait]
    impl ToolForAnybody for NamedTool {
        async fn answer_anybody(&self, _: Arguments) -> Result<String, ToolFailure> {
            Ok(format!("{} ran for anybody", self.0))
        }
    }

    fn definition(name: &str, scope: &str) -> Value {
        json!({
            "name": name,
            "title": "A tool",
            "description": "Does a thing.",
            "scope": scope,
            "annotations": { "readOnlyHint": scope == "read" },
            "inputSchema": { "type": "object" },
            "errorCodes": [],
        })
    }

    fn list_of(definitions: &[Value], tool_names: &[&'static str]) -> ToolList {
        let file_text = json!({ "tools": definitions }).to_string();
        let definitions = read_definitions(&file_text).expect("the file is right");
        let tools: Vec<Arc<dyn McpTool>> = tool_names
            .iter()
            .map(|name| Arc::new(NamedTool(name)) as Arc<dyn McpTool>)
            .collect();
        ToolList::new(&definitions, &tools)
    }

    fn names_for(tool_list: &ToolList, caller: &Caller) -> Vec<String> {
        let listed = tool_list.listed_for(caller);
        listed.iter().map(|tool| tool.name.to_string()).collect()
    }

    fn bearer(scope: ApiTokenScope) -> Caller {
        Caller::Bearer(TokenBearer {
            token_id: "token".to_owned(),
            scope,
            person: User {
                id: "person".to_owned(),
                name: "Shibbir".to_owned(),
                email: "shibbir@example.com".to_owned(),
                role: "member".to_owned(),
                avatar_id: None,
            },
            team_id: None,
        })
    }

    // AC: MC-07.1
    #[test]
    fn mc_07_1_the_list_has_the_order_of_the_file_and_only_what_both_sides_have() {
        let definitions =
            ["second", "first", "without_a_type"].map(|name| definition(name, "read"));
        let tool_list = list_of(&definitions, &["first", "second", "without_a_definition"]);
        let names = names_for(&tool_list, &bearer(ApiTokenScope::Read));
        assert_eq!(names, ["second", "first"]);
    }

    // AC: MC-07.1
    #[test]
    fn mc_07_1_a_broken_file_is_refused() {
        let mut unknown_field = definition("reads", "read");
        unknown_field["scopes"] = json!("read");
        let mut without_codes = definition("reads", "read");
        without_codes
            .as_object_mut()
            .expect("an object")
            .remove("errorCodes");
        for broken in [unknown_field, without_codes, definition("reads", "write")] {
            let file_text = json!({ "tools": [broken] }).to_string();
            assert!(read_definitions(&file_text).is_err(), "{file_text}");
        }
    }

    // AC: MC-07.2
    #[tokio::test]
    async fn mc_07_2_a_read_token_neither_sees_nor_calls_a_tool_that_writes() {
        let definitions = [
            definition("reads", "read"),
            definition("writes", "read_write"),
        ];
        let tool_list = list_of(&definitions, &["reads", "writes"]);
        assert_eq!(
            names_for(&tool_list, &bearer(ApiTokenScope::Read)),
            ["reads"]
        );
        assert_eq!(
            names_for(&tool_list, &bearer(ApiTokenScope::ReadWrite)),
            ["reads", "writes"]
        );

        let call = |name: &'static str, scope| {
            let tool_list = tool_list.clone();
            async move { tool_list.call(name, bearer(scope), JsonObject::new()).await }
        };
        for (name, scope) in [
            ("reads", ApiTokenScope::Read),
            ("reads", ApiTokenScope::ReadWrite),
            ("writes", ApiTokenScope::ReadWrite),
        ] {
            let answer = call(name, scope).await.expect("there is such a tool");
            assert_eq!(answer.expect("it runs"), format!("{name} ran"));
        }
        let refusal = call("writes", ApiTokenScope::Read).await;
        let failure = refusal.expect("there is such a tool").expect_err("refused");
        assert!(matches!(
            failure.error,
            AppError::InsufficientScope {
                needed_scope: ApiTokenScope::ReadWrite
            }
        ));
        assert!(
            call("no_such_tool", ApiTokenScope::ReadWrite)
                .await
                .is_none()
        );
    }

    // AC: MC-02.5
    #[tokio::test]
    async fn mc_02_5_without_a_token_there_is_only_what_needs_none() {
        let definitions = ["reads", "open"].map(|name| definition(name, "read"));
        let tool_list = list_of(&definitions, &["reads", "open"]);
        assert_eq!(names_for(&tool_list, &Caller::Anybody), ["open"]);
        let call = |name| tool_list.call(name, Caller::Anybody, JsonObject::new());
        let answer = call("open").await.expect("there is such a tool");
        assert_eq!(answer.expect("it runs"), "open ran for anybody");
        assert!(call("reads").await.is_none());
        assert!(call("no_such_tool").await.is_none());
    }
}
