//! The link and the text of an invitation's mail are in no table and no log line (SV-11.6), over the
//! real router and a real database. The one test has a binary to
//! itself: a test beside it that logs without a subscriber can turn a line off for the whole process.
//! No assertion message prints an address, a link or an id.

mod common;

use dbtablesketch_server::config::{LogFormat, LogLevel};
use dbtablesketch_server::logging::log_subscriber;
use tokio::sync::Semaphore;

use common::captured_logs::CapturedLogs;
use common::invitation_steps::NEW_EMAIL;
use common::inviting_server::{InvitingServer, PLACES, text_of};
use common::keeping_sender::{KeepingSender, refused_for_good};

// AC: SV-11.6
#[tokio::test]
async fn sv_11_6_no_table_and_no_log_line_holds_the_token_or_the_text_of_an_invitations_mail() {
    let captured_logs = CapturedLogs::default();
    let log_writer = captured_logs.clone();
    // The only test in this binary, so it owns the process-wide subscriber.
    tracing::subscriber::set_global_default(log_subscriber(
        LogFormat::Text,
        LogLevel::Debug,
        move || log_writer.clone(),
    ))
    .expect("the test's subscriber is the first");
    let sender = KeepingSender::new(vec![refused_for_good()], Semaphore::MAX_PERMITS);
    let inviting = InvitingServer::start("secrets", sender.clone()).await;
    let mut tokens = Vec::new();
    for place in PLACES {
        let made = inviting.invite(place, NEW_EMAIL).await;
        let (_, token) = text_of(&made, "link")
            .split_once('#')
            .expect("the token is after the #");
        tokens.push(token.to_owned());
        inviting.settle().await;
    }
    let logs = captured_logs.lines_with("").join("\n");
    assert!(
        logs.contains("team_invitation"),
        "the failed mail is logged"
    );
    let tables = format!("{:?}", inviting.server.people.database.contents().await);
    for (place, text) in [("a log line", &logs), ("a table", &tables)] {
        assert!(!text.contains("invited you"), "{place} holds a mail's text");
        assert!(
            tokens.iter().all(|token| !text.contains(token)),
            "{place} holds a token"
        );
    }
    assert!(!logs.contains(NEW_EMAIL), "a log line holds the address");
}
