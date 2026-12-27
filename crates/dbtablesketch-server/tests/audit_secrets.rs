//! No event of the audit log holds a password, a token, an email, a person's name or anything from
//! inside a diagram (SV-12.3): every request of the three tables and every one
//! that changes an account is sent over the real router and a
//! real database (SQLite, or PostgreSQL when `DBTABLESKETCH_TEST_DATABASE_URL` is set), and the whole
//! log is read after each.

mod common;

use common::audited_requests::{
    check_every_account_request, check_every_diagram_request, check_every_instance_request,
    check_every_team_request,
};

// AC: SV-12.3
#[tokio::test]
async fn sv_12_3_no_event_of_a_team_holds_a_secret_or_a_person_s_name() {
    check_every_team_request().await;
}

// AC: SV-12.3
#[tokio::test]
async fn sv_12_3_no_event_of_a_diagram_holds_a_secret_or_anything_from_inside_it() {
    check_every_diagram_request().await;
}

// AC: SV-12.3
#[tokio::test]
async fn sv_12_3_no_event_of_the_instance_holds_a_secret_or_an_address() {
    check_every_instance_request().await;
}

// AC: SV-12.3
#[tokio::test]
async fn sv_12_3_no_event_of_an_account_holds_a_secret_a_name_or_an_address() {
    check_every_account_request().await;
}
