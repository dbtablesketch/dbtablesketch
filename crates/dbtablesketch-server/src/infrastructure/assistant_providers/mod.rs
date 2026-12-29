//! The adapters of the assistant's provider port, one for each kind of API (AI-11, decision D32), on
//! one HTTP client and one reader of event streams.

mod event_stream;
pub mod http_client;
pub mod openai_compatible;
