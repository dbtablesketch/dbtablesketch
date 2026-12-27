//! The audit log (SV-12, decision D25): who did what with access, teams, accounts and settings. Each
//! change writes one event in its own transaction; a refused one, and one to what is there already,
//! writes none.

pub mod event;
pub mod kind;
