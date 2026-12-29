//! Makes a diagram and stores it in one place, for a program that sends what the app would import (AP-06).

use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::FromRef;
use dbtablesketch_core::import::{ImportWarning, SkippedStatement};
use dbtablesketch_core::model::Dialect;

use super::import_places::ImportPlaces;
use super::{DiagramInput, MadeDiagram, MakingError, make_diagram};
use crate::error::AppError;
use crate::features::accounts::repository::User;
use crate::features::auth::clock::Clock;
use crate::features::diagrams::repository::DiagramListEntry;
use crate::features::diagrams::service::DiagramService;
use crate::state::AppState;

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
    /// The warnings of the import log (IM-04.1), by line.
    pub warnings: Vec<ImportWarning>,
    /// The statements the import did not read, by line.
    pub skipped: Vec<SkippedStatement>,
}

/// Makes diagrams and stores them.
#[derive(Clone)]
pub struct DiagramMakingService {
    diagrams: DiagramService,
    clock: Arc<dyn Clock>,
    import_places: Arc<ImportPlaces>,
    /// The largest document the server stores (SV-05.8).
    max_diagram_bytes: usize,
}

impl FromRef<AppState> for DiagramMakingService {
    fn from_ref(state: &AppState) -> Self {
        Self {
            diagrams: DiagramService::from_ref(state),
            clock: state.clock.clone(),
            import_places: state.import_places.clone(),
            max_diagram_bytes: state.max_diagram_bytes,
        }
    }
}

impl DiagramMakingService {
    /// Makes the diagram and stores it as the creator's own, or in the team, with the grants a new
    /// diagram has there (AP-06.2). A refusal stores nothing. It goes on to its end when the client has
    /// hung up (AP-06.7).
    pub async fn make_and_store(
        &self,
        creator: &User,
        team_id: Option<&str>,
        order: DiagramOrder,
    ) -> Result<StoredMadeDiagram, MakingError> {
        // Before it waits for a place: nothing of it is going to be read (AP-10.5).
        order.input.check_size()?;
        let service = self.clone();
        let creator = creator.clone();
        let team_id = team_id.map(str::to_owned);
        // A request ends with its connection, a task does not.
        tokio::spawn(async move {
            service
                .make_and_store_in_a_place(&creator, team_id.as_deref(), order)
                .await
        })
        .await
        .map_err(AppError::internal)?
    }

    /// As [`DiagramMakingService::make_and_store`], once an import may run (AP-10.6).
    async fn make_and_store_in_a_place(
        &self,
        creator: &User,
        team_id: Option<&str>,
        order: DiagramOrder,
    ) -> Result<StoredMadeDiagram, MakingError> {
        // Kept until the diagram is stored, since storing a large one reads all of it once more.
        let _place = self.import_places.take().await?;
        let DiagramOrder {
            input,
            name,
            dialect,
        } = order;
        let MadeDiagram {
            document,
            warnings,
            skipped,
            ..
        } = make_diagram(input, name, dialect, self.clock.clone()).await?;
        // The editor could not save such a diagram.
        if document.len() > self.max_diagram_bytes {
            return Err(AppError::DiagramTooLarge.into());
        }
        let created = self
            .diagrams
            .create(creator, team_id.map(str::to_owned), Bytes::from(document))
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
