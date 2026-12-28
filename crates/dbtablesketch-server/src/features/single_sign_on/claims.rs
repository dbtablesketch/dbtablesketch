//! What the claim that names a person's teams says (TM-10.5).

use serde_json::{Map, Value};

use super::identity::ProviderClaims;
use super::settings::{SingleSignOnSettings, is_claim_text};

/// The claim that names the claims a provider left out, for their size for example, and where it keeps
/// them (OpenID Connect Core 1.0, 5.6.2).
const LEFT_OUT_CLAIMS_NAME: &str = "_claim_names";

/// What a sign-in says about the person's teams. Not `Debug`: no claim may reach the log.
pub enum TeamValues {
    /// Nobody asks: the admin named no claim.
    NotAsked,
    /// The values of the claim, none when the token does not have it.
    Known(Vec<String>),
    /// The claim is there and is no text or list of texts, or the provider left it out.
    Unreadable,
}

impl TeamValues {
    /// Reads the claim the admin named.
    pub fn of(settings: &SingleSignOnSettings, claims: &ProviderClaims) -> Self {
        if settings.groups_claim.is_empty() {
            return Self::NotAsked;
        }
        let name = &settings.groups_claim;
        if is_left_out(claims.value(LEFT_OUT_CLAIMS_NAME), name) {
            return Self::Unreadable;
        }
        match claims.value(name) {
            None => Self::Known(Vec::new()),
            Some(Value::String(text)) => Self::known([text.as_str()]),
            Some(Value::Array(entries)) => {
                let texts: Option<Vec<&str>> = entries.iter().map(Value::as_str).collect();
                texts.map_or(Self::Unreadable, Self::known)
            }
            Some(_) => Self::Unreadable,
        }
    }

    /// The values that a team can list. No team lists another one, and a database may refuse its
    /// characters.
    fn known<'a>(texts: impl IntoIterator<Item = &'a str>) -> Self {
        let values = texts
            .into_iter()
            .filter(|text| !text.is_empty() && is_claim_text(text))
            .map(str::to_owned)
            .collect();
        Self::Known(values)
    }

    /// The values to follow, `None` when no membership may change.
    pub fn to_follow(&self) -> Option<&[String]> {
        match self {
            Self::Known(values) => Some(values),
            Self::NotAsked | Self::Unreadable => None,
        }
    }
}

/// Whether the provider says that it left the claim out. What it says in another form than an object
/// is unclear, so it counts as yes.
fn is_left_out(left_out_claims: Option<&Value>, name: &str) -> bool {
    match left_out_claims {
        None => false,
        Some(claims) => claims
            .as_object()
            .is_none_or(|claims: &Map<String, Value>| claims.contains_key(name)),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::features::single_sign_on::settings::{
        GivenSingleSignOnSettings, StoredSingleSignOnSettings,
    };
    use crate::infrastructure::instance_key::InstanceKey;

    /// What a token with these claims says when the admin named this claim.
    fn read(groups_claim: &str, claims: Value) -> Option<Option<Vec<String>>> {
        let stored = StoredSingleSignOnSettings {
            sso_groups_claim: groups_claim.to_owned(),
            ..StoredSingleSignOnSettings::default()
        };
        let instance_key = InstanceKey::generate().expect("the system gives random bytes");
        let settings = SingleSignOnSettings::new(
            &GivenSingleSignOnSettings::default(),
            &stored,
            &instance_key,
        );
        let claims = ProviderClaims::new(claims.as_object().expect("an object").clone());
        match TeamValues::of(&settings, &claims) {
            TeamValues::NotAsked => None,
            TeamValues::Known(values) => Some(Some(values)),
            TeamValues::Unreadable => Some(None),
        }
    }

    // AC: TM-10.5
    #[test]
    fn tm_10_5_a_missing_claim_is_no_group_and_an_unclear_one_is_not_read() {
        let no_group = Some(Some(Vec::new()));
        let unreadable = Some(None);
        let known = |values: &[&str]| {
            let values = values.iter().map(|value| (*value).to_owned()).collect();
            Some(Some(values))
        };
        for (claims, expected) in [
            (json!({}), no_group.clone()),
            (json!({ "groups": [] }), no_group.clone()),
            (json!({ "groups": "" }), no_group.clone()),
            (json!({ "groups": "designers" }), known(&["designers"])),
            (json!({ "groups": ["/a", "/b c"] }), known(&["/a", "/b c"])),
            // No team can list these, and the rest of the claim is as good as without them.
            (json!({ "groups": ["", "a\u{0}b", "a"] }), known(&["a"])),
            (json!({ "groups": null }), unreadable.clone()),
            (json!({ "groups": 7 }), unreadable.clone()),
            (json!({ "groups": true }), unreadable.clone()),
            (
                json!({ "groups": { "designers": true } }),
                unreadable.clone(),
            ),
            (json!({ "groups": ["designers", 7] }), unreadable.clone()),
            (json!({ "groups": [["designers"]] }), unreadable.clone()),
            (
                json!({ "_claim_names": { "groups": "src1" } }),
                unreadable.clone(),
            ),
            (
                json!({ "_claim_names": { "groups": "src1" }, "groups": ["designers"] }),
                unreadable.clone(),
            ),
            (json!({ "_claim_names": { "roles": "src1" } }), no_group),
            (json!({ "_claim_names": "groups" }), unreadable),
        ] {
            assert_eq!(read("groups", claims.clone()), expected, "{claims}");
        }
    }

    // AC: TM-10.5
    #[test]
    fn tm_10_5_nobody_asks_without_a_claim_named() {
        assert_eq!(read("", json!({ "groups": ["designers"], "": "a" })), None);
    }
}
