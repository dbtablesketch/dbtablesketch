//! Makes a diagram, and stores it in one place, for a program that sends what the app would import (AP-06).

use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;
use dbtablesketch_core::import::{ImportWarning, SkippedStatement};
use dbtablesketch_core::model::Dialect;

use super::import_places::ImportPlaces;
use super::{DiagramInput, MadeDiagram, MakingError, make_diagram};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::api::idempotency::{IdempotencyService, KeyedRequest, MadeByKey, MadeOnce};
use crate::features::auth::clock::Clock;
use crate::features::diagrams::repository::DiagramListEntry;
use crate::features::diagrams::service::DiagramService;
use crate::state::AppState;

/// What a request with a key that made a diagram is answered when the token cannot read that any more.
const FIRST_DIAGRAM_GONE_MESSAGE: &str = "The diagram that this Idempotency-Key made is not in the \
     token's place any more, or you cannot open it. Use a new key for a new diagram.";

/// What to make, and how it is called.
#[derive(Debug)]
pub struct DiagramOrder {
    /// What the diagram is made from.
    pub input: DiagramInput,
    /// Its name, which wins over one in the input. It keeps the editor's rule for names.
    pub name: Option<String>,
    /// Its dialect, `None` to find it in the input.
    pub dialect: Option<Dialect>,
}

/// A diagram that is made and stored.
#[derive(Debug)]
pub struct StoredMadeDiagram {
    /// The diagram as the list has it.
    pub entry: DiagramListEntry,
    /// The warnings of the import log (IM-04.1), by line. Empty for a diagram an earlier request made.
    pub warnings: Vec<ImportWarning>,
    /// The statements the import did not read, by line. Empty for such a diagram too.
    pub skipped: Vec<SkippedStatement>,
}

/// Makes diagrams and stores them.
#[derive(Clone)]
pub struct DiagramMakingService {
    diagrams: DiagramService,
    idempotency: IdempotencyService,
    clock: Arc<dyn Clock>,
    import_places: Arc<ImportPlaces>,
    /// The largest document the server stores (SV-05.8).
    max_diagram_bytes: usize,
}

impl FromRef<AppState> for DiagramMakingService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            diagrams: DiagramService::from_ref(state),
            idempotency: IdempotencyService::from_ref(state),
            clock: state.clock.clone(),
            import_places: state.import_places.clone(),
            max_diagram_bytes: state.max_diagram_bytes,
        }
    }
}

impl DiagramMakingService {
    /// Makes the diagram and stores it as the creator's own, or in the team, with the grants a new
    /// diagram has there (AP-06.2). A refusal stores nothing. It goes on to its end when the client has
    /// hung up (AP-06.7). With a key that made a diagram before it answers that one (AP-06.6).
    pub async fn make_and_store(
        &self,
        creator: &User,
        team_id: Option<&str>,
        order: DiagramOrder,
        keyed_request: Option<KeyedRequest>,
    ) -> Result<StoredMadeDiagram, MakingError> {
        // Before it waits for a place: nothing of it is going to be read (AP-10.5).
        order.input.check_size()?;
        let service = self.clone();
        let creator = creator.clone();
        let team_id = team_id.map(str::to_owned);
        // A request ends with its connection, a task does not.
        tokio::spawn(async move {
            match keyed_request {
                Some(keyed_request) => {
                    service
                        .make_and_store_once(creator, team_id, order, keyed_request)
                        .await
                }
                None => {
                    service
                        .make_and_store_in_a_place(&creator, team_id.as_deref(), order, None)
                        .await
                }
            }
        })
        .await
        .map_err(AppError::internal)?
    }

    /// Makes the diagram and stores nothing, in the same queue (AP-10.6). Who hangs up while it waits leaves
    /// the queue; an import that has begun keeps its place to the end.
    pub async fn make_without_storing(
        &self,
        order: DiagramOrder,
    ) -> Result<MadeDiagram, MakingError> {
        order.input.check_size()?;
        let place = self.import_places.take().await?;
        let service = self.clone();
        tokio::spawn(async move {
            let _place = place;
            service.make(order).await
        })
        .await
        .map_err(AppError::internal)?
    }

    async fn make(&self, order: DiagramOrder) -> Result<MadeDiagram, MakingError> {
        let DiagramOrder {
            input,
            name,
            dialect,
        } = order;
        let clock = self.clock.clone();
        make_diagram(input, name, dialect, clock, self.max_diagram_bytes).await
    }

    /// As [`DiagramMakingService::make_and_store`], for the first request with this key alone. The key is
    /// taken before the import waits for its place, and is free again whenever no diagram was stored.
    async fn make_and_store_once(
        &self,
        creator: User,
        team_id: Option<String>,
        order: DiagramOrder,
        keyed_request: KeyedRequest,
    ) -> Result<StoredMadeDiagram, MakingError> {
        let service = self.clone();
        let taken_request = keyed_request.clone();
        let (maker, place_team_id) = (creator.clone(), team_id.clone());
        let make = async move {
            service
                .make_and_store_in_a_place(
                    &maker,
                    place_team_id.as_deref(),
                    order,
                    Some(&taken_request),
                )
                .await
        };
        match self.idempotency.make_once(&keyed_request, make).await? {
            MadeOnce::Now(made) => Ok(made),
            MadeOnce::Before(MadeByKey::Diagram(diagram_id)) => self
                .find_first_diagram(&creator, team_id.as_deref(), &diagram_id)
                .await
                .map_err(Into::into),
            // The key was used at another address (AP-07.3).
            MadeOnce::Before(MadeByKey::Proposal(_)) => Err(AppError::IdempotencyKeyReused.into()),
        }
    }

    /// The diagram an earlier request with the same key made, as it is now.
    async fn find_first_diagram(
        &self,
        creator: &User,
        team_id: Option<&str>,
        diagram_id: &str,
    ) -> Result<StoredMadeDiagram, AppError> {
        let found = self
            .diagrams
            .find_in_place(creator, team_id, diagram_id)
            .await;
        let entry = found.map_err(|error| match error {
            AppError::NotFound { .. } => AppError::NotFound {
                message: FIRST_DIAGRAM_GONE_MESSAGE.to_owned(),
            },
            error => error,
        })?;
        Ok(StoredMadeDiagram {
            entry,
            warnings: Vec::new(),
            skipped: Vec::new(),
        })
    }

    /// As [`DiagramMakingService::make_and_store`], once an import may run (AP-10.6).
    async fn make_and_store_in_a_place(
        &self,
        creator: &User,
        team_id: Option<&str>,
        order: DiagramOrder,
        keyed_request: Option<&KeyedRequest>,
    ) -> Result<StoredMadeDiagram, MakingError> {
        // Kept until the diagram is stored, since storing a large one reads all of it once more.
        let _place = self.import_places.take().await?;
        let MadeDiagram {
            document,
            warnings,
            skipped,
            ..
        } = self.make(order).await?;
        // The editor could not save such a diagram.
        if document.len() > self.max_diagram_bytes {
            return Err(AppError::DiagramTooLarge.into());
        }
        let created = self
            .diagrams
            .create_for_request(
                creator,
                team_id.map(str::to_owned),
                Bytes::from(document),
                keyed_request,
            )
            .await?;
        let entry = self
            .diagrams
            .find_in_place(creator, team_id, &created.id)
            .await?;
        Ok(StoredMadeDiagram {
            entry,
            warnings,
            skipped,
        })
    }
}
