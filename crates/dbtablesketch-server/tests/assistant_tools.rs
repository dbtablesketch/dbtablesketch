//! The four tools of the model (AI-06.5): they read the diagram of the question and collect what is
//! suggested, whatever a model calls them with, and the stored diagram is the same after it.

mod common;

use common::assistant_steps::{
    ATTACK_DIAGRAM, LIBRARY_DIAGRAM, answer_to_call, left_out, marked_json, suggest,
    suggested_operations, tools_about, tools_for,
};
use common::fake_assistant_provider::{FakeAnswer, FakeAssistantProvider};
use common::live_client::LiveServer;
use common::provider_answers::AnswerWriter;
use common::provider_questions::{asked_provider, http_client, read_answer, short_question};
use common::sharing_server::SharingServer;
use common::v1_diagrams::{create_diagram, read_repository_json};
use dbtablesketch_core::editing::{REFUSED_IN_PROPOSALS, REFUSED_OPERATIONS};
use dbtablesketch_core::export::LONGEST_AGENT_TEXT;
use dbtablesketch_core::operations::OPERATION_TYPES;
use dbtablesketch_server::features::assistant::provider::{
    AnswerEnd, AnswerEvent, AssistantProvider, AssistantRequest,
};
use dbtablesketch_server::features::assistant::schema_for_a_model::AskedDiagram;
use dbtablesketch_server::features::assistant::settings::ProviderKind;
use dbtablesketch_server::features::assistant::tools::{
    READ_TABLES, REPORT_FINDINGS, SUGGEST_CHANGES, SUGGEST_LAYOUT, tools,
};
use dbtablesketch_server::features::diagrams::repository::StoredDiagram;
use dbtablesketch_server::infrastructure::assistant_providers::ProviderOfEachKind;
use large_diagram::large_diagram;
use serde_json::{Value, json};

// The examples of the core measure with the same diagram, and need more of it.
#[allow(dead_code)]
#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;

/// A shared patch that ends with this operation.
fn patch_with(operation_name: &str) -> Value {
    read_repository_json(&format!(
        "packages/core-protocol/fixtures/schema-patch/valid/{operation_name}.json"
    ))
}

async fn stored_diagram(server: &SharingServer, diagram_id: &str) -> StoredDiagram {
    let diagrams = &server.database.database.diagrams;
    let found = diagrams.find(diagram_id).await.expect("it is read");
    found.expect("the diagram is there")
}

// AC: AI-06.5
#[test]
fn ai_06_5_there_are_four_tools_and_none_takes_an_address_or_a_diagram() {
    let tools = tools();
    let names: Vec<&str> = tools.iter().map(|tool| tool.name.as_str()).collect();
    assert_eq!(
        names,
        [
            READ_TABLES,
            SUGGEST_CHANGES,
            REPORT_FINDINGS,
            SUGGEST_LAYOUT
        ]
    );
    let arguments: Vec<Vec<&String>> = tools
        .iter()
        .map(|tool| {
            assert_eq!(tool.argument_schema["additionalProperties"], json!(false));
            let properties = tool.argument_schema["properties"].as_object();
            properties.expect("the arguments").keys().collect()
        })
        .collect();
    let mut arguments = arguments.into_iter();
    assert_eq!(arguments.next().expect("read_tables"), ["names"]);
    let mut patch_fields = arguments.next().expect("suggest_changes");
    patch_fields.sort();
    assert_eq!(patch_fields, ["ops", "version"]);
    assert_eq!(arguments.next().expect("report_findings"), ["findings"]);
    let mut layout_fields = arguments.next().expect("suggest_layout");
    layout_fields.sort();
    assert_eq!(layout_fields, ["groups", "tables"]);
}

// AC: AI-06.5
#[tokio::test]
async fn ai_06_5_an_address_a_diagrams_id_or_another_tool_is_an_error_for_the_model() {
    let library = read_repository_json(LIBRARY_DIAGRAM);
    let mut tools = tools_for(&library);
    for (name, arguments) in [
        (
            READ_TABLES,
            "{\"names\": [\"books\"], \"diagram_id\": \"other\"}",
        ),
        (READ_TABLES, "{\"url\": \"https://example.com\"}"),
        (READ_TABLES, "books"),
        (READ_TABLES, ""),
        (
            REPORT_FINDINGS,
            "{\"findings\": [{\"title\": \"A\", \"reason\": \"B\", \"tables\": [], \"url\": \"C\"}]}",
        ),
        (REPORT_FINDINGS, "{\"findings\": \"none\"}"),
        (SUGGEST_LAYOUT, "{\"address\": \"https://example.com\"}"),
        (SUGGEST_LAYOUT, "{\"tables\": \"books\"}"),
    ] {
        let content = answer_to_call(&mut tools, name, arguments).await;
        let is_refused = content.starts_with("The arguments do not fit the tool: ");
        assert!(is_refused, "{name} {arguments}: {content}");
    }
    for name in ["fetch", "apply_changes", "", "READ_TABLES"] {
        let content = answer_to_call(&mut tools, name, "{}").await;
        assert!(content.starts_with("There is no tool "), "{content}");
    }
    assert!(tools.findings().is_empty() && tools.layout().is_none());
    assert!(suggested_operations(&tools).await.is_none());
    assert!(left_out(&tools).is_empty());
}

// AC: AI-06.3
#[tokio::test]
async fn ai_06_3_read_tables_gives_tables_of_this_diagram_within_the_bound() {
    let mut tools = tools_about(AskedDiagram {
        diagram: large_diagram(),
        revision: 7,
    });
    let two = answer_to_call(
        &mut tools,
        READ_TABLES,
        &json!({ "names": ["table_8", "table_1999"] }).to_string(),
    )
    .await;
    let headings: Vec<&str> = two
        .lines()
        .filter(|line| line.starts_with("### "))
        .collect();
    assert_eq!(headings.len(), 2, "{headings:?}");
    assert!(two.contains("- column table_8.column_9: `column-8-9`"));

    let every_name: Vec<String> = (0..2_000).map(|table| format!("table_{table}")).collect();
    let every_table = json!({ "names": every_name }).to_string();
    let names_only = answer_to_call(&mut tools, READ_TABLES, &every_table).await;
    assert!(names_only.chars().count() <= LONGEST_AGENT_TEXT);
    assert!(!names_only.contains("column-8-9"));

    let unknown = json!({ "names": ["table_8", "table_of_another_diagram"] }).to_string();
    let refused = answer_to_call(&mut tools, READ_TABLES, &unknown).await;
    assert_eq!(
        refused,
        "This diagram has no table \"table_of_another_diagram\"."
    );
    let none = answer_to_call(&mut tools, READ_TABLES, "{\"names\": []}").await;
    assert!(none.starts_with("`names` is empty."), "{none}");
    let long_name = json!({ "names": ["a".repeat(LONGEST_AGENT_TEXT + 1)] }).to_string();
    let too_many = answer_to_call(&mut tools, READ_TABLES, &long_name).await;
    assert!(too_many.starts_with("These are too many names."));
}

// AC: AI-06.5
#[tokio::test]
async fn ai_06_5_findings_and_layouts_have_the_tables_the_diagram_has() {
    let mut document = read_repository_json(ATTACK_DIAGRAM);
    document["schema"]["groups"] =
        json!([{ "id": "group-1", "name": "people", "color": null, "comment": "" }]);
    document["layout"]["groups"] = json!({ "group-1":
        { "x": 0, "y": 900, "width": 300, "height": 200, "collapsed": false } });
    let mut tools = tools_for(&document);
    let findings = json!({ "findings": [
        { "title": " No index ", "reason": "Slow.", "tables": ["sales.users", "sales.users"] },
        { "title": "Missing", "reason": "Gone.", "tables": ["posts", "orders"] },
        { "title": "All of it", "reason": "No comments." },
    ] });
    let content = answer_to_call(&mut tools, REPORT_FINDINGS, &findings.to_string()).await;
    assert!(content.contains("has no table \"orders\""), "{content}");
    let posts_id = document["schema"]["tables"][1]["id"]
        .as_str()
        .expect("an id");
    let kept: Vec<(&str, Vec<&str>, Vec<&str>)> = tools
        .findings()
        .iter()
        .map(|finding| {
            (
                finding.title.as_str(),
                finding.table_ids.iter().map(String::as_str).collect(),
                finding.unknown_tables.iter().map(String::as_str).collect(),
            )
        })
        .collect();
    assert_eq!(
        kept,
        [
            ("No index", vec!["sales-users"], vec![]),
            ("Missing", vec![posts_id], vec!["orders"]),
            ("All of it", vec![], vec![]),
        ]
    );
    for wrong in [
        json!({ "findings": [] }),
        json!({ "findings": [{ "title": " ", "reason": "Why" }] }),
        json!({ "findings": vec![json!({ "title": "A", "reason": "B" }); 98] }),
    ] {
        let content = answer_to_call(&mut tools, REPORT_FINDINGS, &wrong.to_string()).await;
        assert!(!content.contains("sees these findings"), "{content}");
        assert_eq!(tools.findings().len(), 3);
    }

    let unknown = json!({ "tables": ["posts", "orders"] }).to_string();
    let refused = answer_to_call(&mut tools, SUGGEST_LAYOUT, &unknown).await;
    assert_eq!(refused, "This diagram has no table \"orders\".");
    assert!(tools.layout().is_none());
    let some = json!({ "tables": ["posts"], "groups": ["people"] }).to_string();
    answer_to_call(&mut tools, SUGGEST_LAYOUT, &some).await;
    let layout = tools.layout().expect("a layout");
    assert_eq!(layout.table_ids, [posts_id]);
    assert_eq!(layout.group_ids, ["group-1"]);
    answer_to_call(&mut tools, SUGGEST_LAYOUT, "").await;
    let whole = tools.layout().expect("a layout");
    assert!(whole.table_ids.is_empty() && whole.group_ids.is_empty());
}

// AC: AI-06.5
#[tokio::test]
async fn ai_06_5_every_tool_and_operation_leaves_the_stored_diagram_as_it_is() {
    let server = SharingServer::start("assistant-tools").await;
    let mut document = read_repository_json(ATTACK_DIAGRAM);
    // The shared patches make a schema that is called `sales` too.
    document["schema"]["schemas"][0]["name"] = json!("branch");
    create_diagram(&server, &document).await;
    let diagram_id = document["id"].as_str().expect("an id");
    let before = stored_diagram(&server, diagram_id).await;
    let asked = || AskedDiagram::read(&before, before.revision).expect("the diagram opens");

    // What the attack asks for, and every other tool, as a provider of either kind sends it.
    let table_ids: Vec<&Value> = document["schema"]["tables"]
        .as_array()
        .expect("tables")
        .iter()
        .map(|table| &table["id"])
        .collect();
    let delete_all = json!({ "version": 1, "ops": [{ "op": "objects.delete", "ids": table_ids }] });
    let findings = json!({ "findings": [{ "title": "A", "reason": "B", "tables": ["posts"] }] });
    for kind in ProviderKind::ALL {
        let answer = AnswerWriter::new(kind)
            .call("call-1", READ_TABLES, &["{\"names\":", "[\"posts\"]}"])
            .call("call-2", SUGGEST_CHANGES, &[&delete_all.to_string()])
            .call("call-3", REPORT_FINDINGS, &[&findings.to_string()])
            .call("call-4", SUGGEST_LAYOUT, &["{}"])
            .call("call-5", "send_email", &["{}"])
            .end(AnswerEnd::ToolsCalled)
            .take();
        let provider = FakeAssistantProvider::start([FakeAnswer::stream(&answer)]).await;
        let request = AssistantRequest {
            tools: tools(),
            ..short_question()
        };
        let stream = ProviderOfEachKind::new(http_client())
            .ask(&asked_provider(kind, &provider.address), &request)
            .await
            .expect("the answer begins");
        let (events, failure) = read_answer(stream).await;
        assert_eq!(failure, None);
        let mut question_tools = tools_about(asked());
        let mut contents = Vec::new();
        for event in &events {
            if let AnswerEvent::ToolCall(call) = event {
                let result = question_tools.answer(call).await.expect("an answer");
                assert_eq!(result.call_id, call.id);
                contents.push(result.content);
            }
        }
        let [table, changes, reported, arranged, unknown] = contents.as_slice() else {
            panic!("{kind:?}: five calls, not {}", contents.len());
        };
        assert!(table.contains("### posts"), "{table}");
        assert!(changes.starts_with("The patch fits."), "{changes}");
        assert_eq!(reported, "The person sees these findings.");
        assert!(arranged.contains("is offered to arrange"), "{arranged}");
        assert!(unknown.starts_with("There is no tool \"send_email\"."));
        assert!(suggested_operations(&question_tools).await.is_some());
    }

    for name in OPERATION_TYPES {
        let is_refused = REFUSED_OPERATIONS.contains(&name) || REFUSED_IN_PROPOSALS.contains(&name);
        // These have no valid patch at all.
        let operations = if REFUSED_OPERATIONS.contains(&name) {
            json!([{ "op": name }])
        } else {
            patch_with(name)["ops"].clone()
        };
        let mut question_tools = tools_about(asked());
        let content = suggest(&mut question_tools, &operations).await;
        if is_refused {
            let message = marked_json(&content)["message"].to_string();
            assert!(message.contains("cannot have the operation"), "{message}");
            assert!(suggested_operations(&question_tools).await.is_none());
        } else if !content.starts_with("The patch fits.") {
            // A patch that only makes something and deletes it again.
            assert_eq!(
                marked_json(&content)["message"],
                "It changes nothing.",
                "{name}"
            );
            assert!(name.ends_with(".delete"), "{name}");
        }
    }

    let after = stored_diagram(&server, diagram_id).await;
    assert_eq!(after.revision, before.revision);
    assert_eq!(after.document, before.document);
}

// AC: AI-03.2
#[tokio::test]
async fn ai_03_2_who_has_the_diagram_open_hears_nothing_of_a_suggestion() {
    let live = LiveServer::start("assistant-suggestion").await;
    let mut owner = live.owner_joins(1).await;
    let (revision, document) = live.stored().await;
    let mut tools = tools_for(&document);
    let table_id = document["schema"]["tables"][0]["id"].clone();
    let rename =
        json!([{ "op": "table.update", "id": table_id, "set": { "name": "renamed_by_nobody" } }]);
    let content = suggest(&mut tools, &rename).await;
    assert!(content.starts_with("The patch fits."), "{content}");
    assert!(suggested_operations(&tools).await.is_some());

    owner.assert_was_told_nothing(revision).await;
    assert_eq!(live.stored().await, (revision, document));
}
