//! The secret in an unsubscribe link (AC-06.6): the kind and the account it is for, signed with a key
//! made from the instance key for this alone. It is not stored, since every notification has one and it
//! works for as long as the mail lies somewhere.

use super::kind::NotificationKind;
use crate::infrastructure::instance_key::InstanceKey;

/// What the signing key is made for: a signature for anything else is none here.
const SIGNATURE_PURPOSE: &str = "unsubscribe from a kind of notification";

/// The one thing a token can do: turn this kind off for this account.
pub struct Unsubscription {
    /// The account.
    pub user_id: String,
    /// The kind.
    pub kind: &'static NotificationKind,
}

impl Unsubscription {
    /// The token, `<kind>.<user id>.<signature>`. The page reads the kind from it.
    pub fn token(&self, instance_key: &InstanceKey) -> String {
        let signed_text = format!("{}.{}", self.kind.name, self.user_id);
        let signature = instance_key.sign(&signed_text, SIGNATURE_PURPOSE);
        format!("{signed_text}.{signature}")
    }

    /// What the token does, `None` for every text this server did not sign and for a kind it no longer
    /// has.
    pub fn from_token(token: &str, instance_key: &InstanceKey) -> Option<Self> {
        let (signed_text, signature) = token.rsplit_once('.')?;
        if !instance_key.has_signed(signed_text, signature, SIGNATURE_PURPOSE) {
            return None;
        }
        let (kind_name, user_id) = signed_text.split_once('.')?;
        Some(Self {
            user_id: user_id.to_owned(),
            kind: NotificationKind::named(kind_name)?,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::features::notifications::diagram_shared::DIAGRAM_SHARED;
    use crate::features::notifications::kind::NOTIFICATION_KINDS;

    const USER_ID: &str = "0193b8a0-0000-7000-8000-000000000002";
    const OTHER_USER_ID: &str = "0193b8a0-0000-7000-8000-000000000003";

    fn new_key() -> InstanceKey {
        InstanceKey::generate().expect("the system gives random bytes")
    }

    fn token_of(user_id: &str, kind: &'static NotificationKind, key: &InstanceKey) -> String {
        Unsubscription {
            user_id: user_id.to_owned(),
            kind,
        }
        .token(key)
    }

    // AC: AC-06.6
    #[test]
    fn ac_06_6_a_token_names_one_kind_of_one_account() {
        let key = new_key();
        for kind in NOTIFICATION_KINDS {
            let token = token_of(USER_ID, kind, &key);
            let read = Unsubscription::from_token(&token, &key).expect("the token works");
            assert_eq!(read.kind, kind);
            assert!(read.user_id == USER_ID, "the account");
            let is_plain = token
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || b"-_.".contains(&byte));
            assert!(is_plain, "a link holds it as it is");
        }
    }

    // AC: AC-06.6
    #[test]
    fn ac_06_6_a_token_with_a_changed_byte_does_nothing() {
        let key = new_key();
        let token = token_of(USER_ID, &DIAGRAM_SHARED, &key);
        for index in 0..token.len() {
            for bit in 0..7 {
                let mut bytes = token.clone().into_bytes();
                bytes[index] ^= 1 << bit;
                let changed = String::from_utf8(bytes).expect("the token stays ASCII");
                assert!(
                    Unsubscription::from_token(&changed, &key).is_none(),
                    "bit {bit} of byte {index}"
                );
            }
        }
        for (case, changed) in [
            ("empty", String::new()),
            ("two dots", "..".to_owned()),
            ("longer", format!("{token}0")),
            ("shorter", token[..token.len() - 1].to_owned()),
            (
                "without its signature",
                format!("diagram_shared.{USER_ID}."),
            ),
        ] {
            assert!(
                Unsubscription::from_token(&changed, &key).is_none(),
                "{case}"
            );
        }
    }

    // AC: AC-06.6
    #[test]
    fn ac_06_6_a_signature_is_for_its_own_kind_account_server_and_purpose() {
        let key = new_key();
        let token = token_of(USER_ID, &DIAGRAM_SHARED, &key);
        let (_, signature) = token.rsplit_once('.').expect("the token has a signature");
        let signed_text = format!("diagram_shared.{USER_ID}");
        let other_purpose = key.sign(&signed_text, "something else");
        for (case, forged) in [
            (
                "another kind",
                format!("invitation_accepted.{USER_ID}.{signature}"),
            ),
            (
                "another account",
                format!("diagram_shared.{OTHER_USER_ID}.{signature}"),
            ),
            ("another purpose", format!("{signed_text}.{other_purpose}")),
            (
                "another server",
                token_of(USER_ID, &DIAGRAM_SHARED, &new_key()),
            ),
        ] {
            assert!(
                Unsubscription::from_token(&forged, &key).is_none(),
                "{case}"
            );
        }
        let unknown_kind = format!("retired_kind.{USER_ID}");
        let signature = key.sign(&unknown_kind, SIGNATURE_PURPOSE);
        let retired = format!("{unknown_kind}.{signature}");
        assert!(Unsubscription::from_token(&retired, &key).is_none());
    }
}
