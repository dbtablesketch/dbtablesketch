//! Coming back to a live diagram: with changes that a page of before could not send (RT-04.8), and after
//! more than a day (RT-04.6). The real binary that is killed and stopped is in `binary.rs`. SQLite, or
//! PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set.

mod common;

use serde_json::json;

use common::fixed_now;
use common::live_client::{LiveServer, batch_id, batch_message, join_message, rename_diagram};

const ONE_DAY_SECONDS: i64 = 24 * 60 * 60;

// AC: RT-04.8
#[tokio::test]
async fn rt_04_8_a_new_page_hears_what_the_server_has_and_sends_the_rest_under_its_ids() {
    let live = LiveServer::start("next-page").await;
    live.grant(Some("edit")).await;
    let mut owner = live.owner_joins(1).await;
    let mut member = live.member_joins(1).await;
    owner
        .send(batch_message(1, 1, rename_diagram("Stored")))
        .await;
    let stored = owner.receive().await;
    member.receive().await;
    drop(owner);
    member
        .send(batch_message(2, 2, rename_diagram("By the member")))
        .await;
    let by_the_member = member.receive().await;

    // The page of before belongs to another version of the server by now.
    let mut old_page = live.connect(&live.server.owner_token).await;
    let mut old_join = join_message(1);
    old_join["app_version"] = json!("0.0.1");
    old_page.send(old_join).await;
    assert_eq!(
        old_page.receive().await,
        json!({ "type": "reload_needed", "app_version": env!("CARGO_PKG_VERSION") })
    );

    // The next one asks from the revision under the oldest change that waited, and finds the first.
    let (mut new_page, joined) = live.join(&live.server.owner_token, 1).await;
    assert_eq!(joined["revision"], 3);
    let missed = new_page.receive_batches(2).await;
    assert_eq!(missed[0]["batch_id"], stored["batch_id"]);
    assert_eq!(missed[1]["batch_id"], by_the_member["batch_id"]);

    let waited = batch_message(3, 1, rename_diagram("Waited"));
    new_page.send(waited.clone()).await;
    let confirmed = new_page.receive().await;
    assert_eq!(confirmed["batch_id"], batch_id(3));
    assert_eq!(confirmed["revision"], 4);
    // A second page with the same draft sends it too, and nothing happens twice.
    let mut second_page = live.owner_joins(4).await;
    second_page.send(waited).await;
    assert_eq!(second_page.receive().await["revision"], 4);
    assert_eq!(member.receive().await, confirmed);
    member.assert_was_told_nothing(4).await;
    let (revision, document) = live.stored().await;
    assert_eq!(revision, 4);
    assert_eq!(document["name"], "Waited");
}

// AC: RT-04.6
#[tokio::test]
async fn rt_04_6_after_more_than_24_hours_the_diagram_has_to_be_loaded_again() {
    let live = LiveServer::start("a-day-away").await;
    let mut owner = live.owner_joins(1).await;
    owner
        .send(batch_message(1, 1, rename_diagram("Yesterday")))
        .await;
    owner.receive().await;
    drop(owner);

    live.tend_at(ONE_DAY_SECONDS).await;
    let deleted = live.service.delete_old_batches().await;
    deleted.expect("the old batches are looked for");
    let (mut in_time, _) = live.join(&live.server.owner_token, 1).await;
    assert_eq!(in_time.receive().await["batch_id"], batch_id(1));
    drop(in_time);

    let too_late = fixed_now() + time::Duration::seconds(ONE_DAY_SECONDS + 1);
    live.server.clock.set(too_late);
    let deleted = live.service.delete_old_batches().await;
    deleted.expect("the old batches are deleted");
    let mut late = live.connect(&live.server.owner_token).await;
    let reload_needed = json!({ "type": "reload_needed" });
    late.send(join_message(1)).await;
    assert_eq!(late.receive().await, reload_needed);
    // What waited cannot be compared any more, so it changes nothing.
    late.send(batch_message(2, 1, rename_diagram("Too late")))
        .await;
    assert_eq!(late.receive().await, reload_needed);
    let (revision, document) = live.stored().await;
    assert_eq!((revision, &document["name"]), (2, &json!("Yesterday")));
    // Loaded again, it goes on.
    late.assert_was_told_nothing(2).await;
}
