//! Making a diagram from SQL, DBML, a document or a patch, as the app's Import and links do (AP-06, D29). The core
//! does all the reading and the layout; this runs it where no input can end the process (AP-10.7).

mod core_session;
pub mod import_places;
mod import_thread;
mod made_diagram;
pub mod patch_input;
pub mod patch_review;
pub mod service;

pub(crate) use core_session::{CoreSession, SNAP_STEP};
pub(crate) use import_thread::run_on_import_thread;
pub use import_thread::without_quoted_inputs;
pub use made_diagram::{
    DiagramCounts, DiagramInput, MadeDiagram, MakingError, RefusalReason, RefusedInput,
    make_diagram,
};
