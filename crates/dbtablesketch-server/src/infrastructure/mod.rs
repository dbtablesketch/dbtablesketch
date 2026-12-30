//! Adapters that implement the ports: the app database, the password hasher, the clock and the
//! GitHub release source, the mail sender, the sign-in provider and the assistant's providers. Beside
//! them the key that encrypts the instance's secrets.

pub mod argon2_hasher;
pub mod assistant_providers;
pub mod db;
pub mod github_releases;
pub mod instance_key;
pub mod openid_provider;
pub mod smtp_sender;
pub mod system_clock;
