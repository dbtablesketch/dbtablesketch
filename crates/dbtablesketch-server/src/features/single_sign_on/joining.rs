//! Who may join with a sign-in at the provider (TM-08.5): the claim everybody needs, and the account a
//! sign-in makes where the admin or an invitation allows it.

use time::OffsetDateTime;

use super::identity::{ProviderClaims, ProviderIdentity};
use super::settings::SingleSignOnSettings;
use crate::features::accounts::repository::{MEMBER_ROLE, NewUser, User};
use crate::features::accounts::{NAME_MAX_CHARACTERS, email_field_error, name_field_error};
use crate::features::auth::clock::uuid_v7_at;
use crate::features::invitations::invitation::{Invitation, InvitationTarget};
use crate::features::invitations::repository::UsedInvitation;

/// Whether the person has the claim the admin asks of everybody, connected or not.
pub fn has_required_claim(settings: &SingleSignOnSettings, claims: &ProviderClaims) -> bool {
    settings.required_claim.is_empty()
        || claims.has_value(&settings.required_claim, &settings.required_claim_value)
}

/// The email address the provider names, trimmed, when it is one an account can have.
pub fn usable_email(claims: &ProviderClaims) -> Option<&str> {
    claims
        .text("email")
        .filter(|email| email_field_error(email).is_none())
        .map(str::trim)
}

/// Whether the invitation is for this address, compared as sign-up does (AC-01.3).
pub fn is_invited(invitation: &Invitation, email: Option<&str>) -> bool {
    email.is_some_and(|email| invitation.email.trim().eq_ignore_ascii_case(email))
}

/// The member an identity becomes: with the provider's name for them, or the part of the email before
/// the `@` when it names none an account can have, and without a password. The address counts as
/// confirmed only when the provider says so.
pub fn new_member(email: &str, claims: &ProviderClaims, now: OffsetDateTime) -> NewUser {
    let name = claims
        .text("name")
        .filter(|name| name_field_error(name).is_none())
        .map_or_else(
            || {
                let local_part = email.split('@').next().unwrap_or_default();
                local_part.chars().take(NAME_MAX_CHARACTERS).collect()
            },
            |name| name.trim().to_owned(),
        );
    NewUser {
        id: uuid_v7_at(now),
        name,
        email: email.to_owned(),
        password_hash: None,
        email_confirmed_at: claims.is_true("email_verified").then_some(now),
        role: MEMBER_ROLE.to_owned(),
        created_at: now,
    }
}

/// An account to make for an identity nobody is connected to.
pub struct JoiningMember<'a> {
    /// The account.
    pub new_user: NewUser,
    /// The identity it is connected to.
    pub identity: &'a ProviderIdentity,
    /// The invitation it uses up, if it comes with one.
    pub invitation: Option<InvitationToUse<'a>>,
}

/// An invitation that was found open, to be read again where it is used up.
#[derive(Clone, Copy)]
pub struct InvitationToUse<'a> {
    /// The SHA-256 of its token.
    pub token_hash: &'a str,
    /// What it is to.
    pub target: &'a InvitationTarget,
}

/// Somebody who has an account now.
pub struct JoinedMember {
    /// The account.
    pub user: User,
    /// The invitation to a team or a diagram that let them in there, `None` without one.
    pub used_invitation: Option<UsedInvitation>,
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::*;

    fn claims(value: Value) -> ProviderClaims {
        ProviderClaims::new(value.as_object().expect("an object").clone())
    }

    // AC: TM-08.5
    #[test]
    fn tm_08_5_a_required_claim_is_a_text_or_a_list_of_texts_with_the_value() {
        for (claim, is_there) in [
            (json!("designers"), true),
            (json!(["staff", "designers"]), true),
            (json!("Designers"), false),
            (json!("designers staff"), false),
            (json!(["staff"]), false),
            (json!([["designers"]]), false),
            (json!({ "designers": true }), false),
            (json!([]), false),
            (Value::Null, false),
        ] {
            let claims = claims(json!({ "groups": claim }));
            assert_eq!(claims.has_value("groups", "designers"), is_there, "{claim}");
            assert!(!claims.has_value("roles", "designers"));
        }
        assert!(!claims(json!({ "staff": true })).has_value("staff", "true"));
    }

    // AC: TM-08.5
    #[test]
    fn tm_08_5_a_name_nobody_can_have_becomes_the_start_of_the_email() {
        let now = OffsetDateTime::UNIX_EPOCH;
        let too_long = "a".repeat(NAME_MAX_CHARACTERS + 1);
        for (name, stored_name) in [
            (json!(" Mary Shaw "), "Mary Shaw"),
            (json!("  "), "mary"),
            (json!(too_long), "mary"),
            (json!(7), "mary"),
            (Value::Null, "mary"),
        ] {
            let member = new_member("mary@example.com", &claims(json!({ "name": name })), now);
            assert_eq!(member.name, stored_name);
        }
        let long_email = format!("{too_long}@example.com");
        let member = new_member(&long_email, &claims(json!({})), now);
        assert_eq!(member.name.chars().count(), NAME_MAX_CHARACTERS);
    }

    // AC: TM-08.5
    #[test]
    fn tm_08_5_only_the_json_value_true_confirms_the_email() {
        let now = OffsetDateTime::UNIX_EPOCH;
        for (is_verified, confirmed_at) in [
            (json!(true), Some(now)),
            (json!(false), None),
            (json!("true"), None),
            (json!(1), None),
            (Value::Null, None),
        ] {
            let claims = claims(json!({ "email_verified": is_verified }));
            let member = new_member("mary@example.com", &claims, now);
            assert_eq!(member.email_confirmed_at, confirmed_at, "{is_verified}");
        }
    }

    // AC: TM-08.5
    #[test]
    fn tm_08_5_an_email_is_read_as_sign_up_reads_it() {
        for (email, usable) in [
            (json!(" mary@example.com "), Some("mary@example.com")),
            (json!("mary"), None),
            (json!("mary shaw@example.com"), None),
            (json!(format!("{}@example.com", "a".repeat(250))), None),
            (json!(["mary@example.com"]), None),
            (Value::Null, None),
        ] {
            assert_eq!(usable_email(&claims(json!({ "email": email }))), usable);
        }
    }
}
