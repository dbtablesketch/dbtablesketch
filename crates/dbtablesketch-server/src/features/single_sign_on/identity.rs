//! Who somebody is at the provider (TM-08.4).

/// An identity the provider vouched for in a token that passed every check. The issuer and the subject
/// together name the person, never an email. Not `Debug`: neither may reach the log.
pub struct ProviderIdentity {
    /// The provider's issuer.
    pub issuer: String,
    /// The provider's name for the person, which it never gives to another one.
    pub subject: String,
}
