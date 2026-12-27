//! What saving a whole document of 2,000 tables costs while nobody has the diagram open. It uses only
//! what `develop` has too, so that both can be measured.

use std::collections::HashMap;
use std::error::Error;
use std::time::Instant;

use axum::body::Bytes;
use axum::extract::FromRef;
use dbtablesketch_core::file_format::write_compact_json;
use dbtablesketch_server::config::load_startup;
use dbtablesketch_server::features::accounts::repository::{NewUser, User};
use dbtablesketch_server::features::diagrams::service::DiagramService;
use dbtablesketch_server::infrastructure::db::open_app_database;
use dbtablesketch_server::state::AppState;
use large_diagram::large_diagram;
use time::OffsetDateTime;

#[path = "../../dbtablesketch-core/examples/large_diagram/mod.rs"]
mod large_diagram;

const RUN_COUNT: i64 = 40;

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let environment: HashMap<String, String> = std::env::vars().collect();
    let settings = load_startup(["save_speed".into()], &environment)?.settings;
    let database = open_app_database(&settings).await?;
    let user = User {
        id: "user".to_owned(),
        name: "Ada Lovelace".to_owned(),
        email: "ada@example.com".to_owned(),
        role: "admin".to_owned(),
    };
    let new_user = NewUser {
        id: user.id.clone(),
        name: user.name.clone(),
        email: user.email.clone(),
        password_hash: "not-a-hash".to_owned(),
        role: user.role.clone(),
        created_at: OffsetDateTime::now_utc(),
    };
    database.users.create_first_user(new_user).await?;
    let diagram = large_diagram();
    let document = Bytes::from(write_compact_json(&diagram));
    let service = DiagramService::from_ref(&AppState::with_embedded_app(database.clone()));
    service.create(&user, None, document.clone()).await?;
    let mut times = Vec::new();
    for revision in 1..=RUN_COUNT {
        let start = Instant::now();
        service
            .save(&user, &diagram.id, revision, document.clone())
            .await?;
        times.push(start.elapsed().as_secs_f64() * 1_000.0);
    }
    times.sort_by(f64::total_cmp);
    println!(
        "saving, nobody connected     {:>8.3} ms, slowest {:>8.3} ms",
        times[times.len() / 2],
        times[times.len() - 1]
    );
    database.close().await;
    Ok(())
}
