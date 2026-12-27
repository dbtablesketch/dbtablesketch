//! Who reads the audit log and how much of it (SV-12.5 to SV-12.8): the instance admin the
//! instance's, a team's owners and admins the team's.

use std::net::IpAddr;
use std::sync::Arc;

use axum::extract::FromRef;
use time::Duration;

use super::cursor::AuditCursor;
use super::event::AuditSource;
use super::export::{AuditExport, ExportFormat};
use super::filter::{AuditPeopleQuery, AuditQuery};
use super::repository::{AuditLog, AuditRepository, RecordedEvent};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::instance::service::{InstanceSettingsService, require_admin};
use crate::features::teams::repository::TeamRepository;
use crate::features::teams::role::{RoleCheck, TeamRole};
use crate::state::AppState;

/// How many events a page of the list has.
pub const PAGE_EVENT_COUNT: u32 = 50;

/// How many people the search answers at most.
pub const PEOPLE_COUNT: usize = 20;

/// How many events one statement deletes, so that no other write waits long.
const CLEAN_UP_EVENT_COUNT: u32 = 2000;

/// One page of a log.
#[derive(Debug)]
pub struct AuditPage {
    /// The events, the newest first.
    pub events: Vec<RecordedEvent>,
    /// Where the next page starts, `None` on the last one.
    pub next_cursor: Option<AuditCursor>,
}

/// Reads the logs for the signed-in user and deletes old events, with the ports it needs.
#[derive(Clone)]
pub struct AuditService {
    audit: Arc<dyn AuditRepository>,
    teams: Arc<dyn TeamRepository>,
    instance_settings: InstanceSettingsService,
    clock: Arc<dyn Clock>,
}

impl FromRef<AppState> for AuditService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            audit: state.audit.clone(),
            teams: state.teams.clone(),
            instance_settings: InstanceSettingsService::from_ref(state),
            clock: state.clock.clone(),
        }
    }
}

impl AuditService {
    /// One page of the log (SV-12.5, SV-12.7).
    pub async fn read_page(
        &self,
        user: &User,
        log: AuditLog<'_>,
        query: &AuditQuery,
    ) -> Result<AuditPage, AppError> {
        self.require_reader(user, log).await?;
        let filter = query.page_filter(log.scope())?;
        // One more than the page has tells whether another page follows.
        let mut events = self
            .audit
            .read_events(log, &filter, PAGE_EVENT_COUNT + 1, self.clock.now())
            .await?;
        let has_next_page = events.len() > PAGE_EVENT_COUNT as usize;
        events.truncate(PAGE_EVENT_COUNT as usize);
        let next_cursor = events
            .last()
            .filter(|_| has_next_page)
            .map(RecordedEvent::cursor);
        Ok(AuditPage {
            events,
            next_cursor,
        })
    }

    /// The people with an account whom the log names and whose name has the text in it, by name.
    pub async fn find_people(
        &self,
        user: &User,
        log: AuditLog<'_>,
        query: &AuditPeopleQuery,
    ) -> Result<Vec<(String, String)>, AppError> {
        self.require_reader(user, log).await?;
        // Compared here, since SQLite's `lower` knows only the letters of ASCII.
        let search = query.search.as_deref().unwrap_or("").trim().to_lowercase();
        let mut people = self.audit.list_people(log).await?;
        people.retain(|(_, name)| name.to_lowercase().contains(&search));
        people.sort_by_cached_key(|(id, name)| (name.to_lowercase(), id.clone()));
        people.truncate(PEOPLE_COUNT);
        Ok(people)
    }

    /// Starts an export of what the log holds up to now, whose own event is stored before this
    /// answers (SV-12.8).
    pub async fn export(
        &self,
        user: &User,
        log: AuditLog<'_>,
        query: &AuditQuery,
        client_address: IpAddr,
    ) -> Result<AuditExport, AppError> {
        self.require_reader(user, log).await?;
        let (filter, format) = query.export_filter(log.scope())?;
        let now = self.clock.now();
        self.record_export(
            user,
            log,
            format,
            AuditSource::by_user(&user.id, now),
            client_address,
        )
        .await?;
        let filter = filter.ending_before(AuditCursor::at_moment(now));
        Ok(AuditExport::new(
            self.audit.clone(),
            log,
            filter,
            format,
            now,
        ))
    }

    async fn record_export(
        &self,
        user: &User,
        log: AuditLog<'_>,
        format: ExportFormat,
        audit_source: AuditSource<'_>,
        client_address: IpAddr,
    ) -> Result<(), AppError> {
        match log {
            AuditLog::Instance => {
                let audit_source = audit_source.from_address(client_address);
                self.audit
                    .record_instance_export(format, audit_source)
                    .await
            }
            AuditLog::Team(team_id) => {
                let role_check = RoleCheck::new(&user.id, TeamRole::Admin);
                self.audit
                    .record_team_export(role_check, team_id, format, audit_source)
                    .await
            }
        }
    }

    /// Deletes every event older than the setting `audit_days` says and answers how many there were
    /// (SV-12.6).
    pub async fn delete_old_events(&self) -> Result<u64, AppError> {
        let audit_days = self.instance_settings.read().await?.audit_days;
        let moment = self.clock.now() - Duration::days(i64::from(audit_days));
        let mut deleted_count = 0;
        loop {
            let count = self
                .audit
                .delete_events_before(moment, CLEAN_UP_EVENT_COUNT)
                .await?;
            deleted_count += count;
            if count < u64::from(CLEAN_UP_EVENT_COUNT) {
                return Ok(deleted_count);
            }
        }
    }

    /// 403 `forbidden` for the instance's log to anybody but its admin. A team's answers as every
    /// route of row B5: 404 `not_found` outside the team, to the instance admin too, and 403 to a
    /// member.
    async fn require_reader(&self, user: &User, log: AuditLog<'_>) -> Result<(), AppError> {
        let team_id = match log {
            AuditLog::Instance => return require_admin(user),
            AuditLog::Team(team_id) => team_id,
        };
        let team = self.teams.find(&user.id, team_id).await?;
        RoleCheck::new(&user.id, TeamRole::Admin).judge(team.map(|team| team.role))?;
        Ok(())
    }
}

impl RecordedEvent {
    /// The event's place in the log.
    pub fn cursor(&self) -> AuditCursor {
        AuditCursor {
            at: self.at,
            id: self.id.clone(),
        }
    }
}
