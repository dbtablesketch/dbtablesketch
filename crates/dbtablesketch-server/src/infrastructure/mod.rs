//! Adapters that implement the ports: the app database, the password hasher, the clock and the
//! GitHub release source and the mail sender today, AI providers later. Beside them the key that encrypts the
//! instance's secrets.

pub mod argon2_hasher;
pub mod db;
pub mod github_releases;
pub mod instance_key;
pub mod smtp_sender;
pub mod system_clock;
