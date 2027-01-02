//! A call sent twice (MC-04.5, D31, Sent twice): no tool has a header for a key, and an agent whose answer
//! got lost asks again with the same arguments. So the server makes the key of these, and equal calls of
//! one token within 24 hours are one, by what `/v1` does for `Idempotency-Key`.

use sha2::{Digest, Sha256};

use super::arguments::Arguments;
use super::tool_answer::ToolFailure;
use crate::error::AppError;
use crate::features::api::idempotency::{
    KeyedRequest, STILL_CREATING_RETRY_SECONDS, WhileFirstRuns,
};
use crate::features::api::token_bearer::TokenBearer;

/// The call with its key, which has to be made before the tool takes an argument. The order of the fields
/// of an object does not count, at any depth, and an argument that is `null` is as good as left out.
///
/// The key has a space, which no key of a header can have, so the two never meet. It names the tool, so a
/// key always gives what this tool makes.
pub fn keyed_call(
    bearer: &TokenBearer,
    tool_name: &str,
    arguments: &Arguments,
) -> Result<KeyedRequest, AppError> {
    let hash = hash_of_arguments(arguments)?;
    Ok(KeyedRequest {
        token_id: bearer.token_id.clone(),
        key: format!("{tool_name} {hash}"),
        body_hash: hash,
        while_first_runs: WhileFirstRuns::Wait,
    })
}

/// What a call is told that waited too long for the first one like it: `busy`, since no tool has a code for
/// the `still_creating` of `/v1`, which speaks of a header.
pub fn first_call_still_runs() -> ToolFailure {
    ToolFailure {
        error: AppError::ImportsBusy {
            retry_after_seconds: STILL_CREATING_RETRY_SECONDS,
        },
        explanation: Some(
            "The same call was sent before and is still running. Send it again unchanged, and you get \
             what it makes."
                .to_owned(),
        ),
        next_step: None,
    }
}

/// The SHA-256, as lowercase hex, of the arguments as JSON with one line for each. The objects of
/// `serde_json` keep their fields sorted; the test below fails when a dependency changes that.
fn hash_of_arguments(arguments: &Arguments) -> Result<String, AppError> {
    let mut hasher = Sha256::new();
    for argument in arguments.left() {
        // A line break inside of a text is written as `\n`, so none of them looks like the next line.
        hasher.update(serde_json::to_vec(&argument).map_err(AppError::internal)?);
        hasher.update(b"\n");
    }
    let hash = hasher.finalize();
    Ok(hash.iter().map(|byte| format!("{byte:02x}")).collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::accounts::repository::User;
    use crate::features::api_tokens::api_token::ApiTokenScope;

    fn bearer() -> TokenBearer {
        TokenBearer {
            token_id: "token".to_owned(),
            scope: ApiTokenScope::ReadWrite,
            person: User {
                id: "person".to_owned(),
                name: "Shibbir".to_owned(),
                email: "shibbir@example.com".to_owned(),
                role: "member".to_owned(),
                avatar_id: None,
            },
            team_id: None,
        }
    }

    /// The key of a call with these arguments, as they come over the wire.
    fn key_of(tool_name: &str, arguments: &str) -> String {
        let arguments = Arguments::new(serde_json::from_str(arguments).expect("an object"));
        let call = keyed_call(&bearer(), tool_name, &arguments).expect("a key");
        assert_eq!(call.token_id, "token");
        assert_eq!(call.while_first_runs, WhileFirstRuns::Wait);
        assert!(call.key.ends_with(&call.body_hash));
        call.key
    }

    // AC: MC-04.5
    #[test]
    fn mc_04_5_the_order_of_fields_and_what_is_null_make_no_other_call() {
        let first = r#"{"name":"Shop","patch":{"ops":[{"op":"a","set":{"x":1,"y":null}}]}}"#;
        for equal in [
            r#"{"patch":{"ops":[{"set":{"y":null,"x":1},"op":"a"}]},"name":"Shop"}"#,
            r#"{ "name": "Shop", "ddl": null, "patch": {"ops":[{"op":"a","set":{"x":1,"y":null}}]} }"#,
        ] {
            assert_eq!(key_of("a_tool", equal), key_of("a_tool", first), "{equal}");
        }
        for other in [
            r#"{"name":"shop","patch":{"ops":[{"op":"a","set":{"x":1,"y":null}}]}}"#,
            r#"{"patch":{"ops":[{"op":"a","set":{"x":1,"y":null}}]}}"#,
            // In a patch `null` takes a value away.
            r#"{"name":"Shop","patch":{"ops":[{"op":"a","set":{"x":1}}]}}"#,
            r#"{"name":"Shop","patch":{"ops":[{"op":"a","set":{"x":"1","y":null}}]}}"#,
        ] {
            assert_ne!(key_of("a_tool", other), key_of("a_tool", first), "{other}");
        }
        assert_ne!(key_of("another_tool", first), key_of("a_tool", first));
        let in_order = |names: &str| key_of("a_tool", &format!(r#"{{"tables":{names}}}"#));
        assert_ne!(in_order(r#"["a","b"]"#), in_order(r#"["b","a"]"#));
    }

    // AC: MC-04.5
    #[test]
    fn mc_04_5_no_key_of_a_header_can_be_the_key_of_a_call() {
        let key = key_of("create_diagram", "{}");
        assert!(key.starts_with("create_diagram "), "{key}");
        assert!(!key.bytes().all(|byte| byte.is_ascii_graphic()), "{key}");
    }
}
