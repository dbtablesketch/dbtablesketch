//! Whose key a question uses (AI-13.3, AI-13.4), decided in one place. Neither key ever takes the place
//! of the other because something failed: only what somebody has set decides.

use serde::{Deserialize, Serialize};

/// Whose key pays for a question, as the API writes it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum KeyOwner {
    /// The key of the person who asks.
    Own,
    /// The instance's, which its admin set up. Also of a provider that needs no key.
    #[default]
    Instance,
}

/// What is set when somebody asks.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct KeySituation {
    /// Whether the person has a key that does not rest.
    pub is_own_key_usable: bool,
    /// Whether the person chose the instance's provider in place of their key.
    pub uses_instance: bool,
    /// Whether the admin has set a provider up that works.
    pub is_instance_usable: bool,
    /// Whether the admin allows own keys.
    pub are_own_keys_allowed: bool,
}

/// Whose key a question uses.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum KeyChoice {
    /// This one's.
    Of(KeyOwner),
    /// Nobody's, so there is no assistant for this person.
    Nobody {
        /// Whether the person could have one by their own settings (AI-13.6).
        can_use_own_key: bool,
    },
}

impl KeySituation {
    /// The key for this person's next question. Who chose the instance's provider does not pay with
    /// their own key once that provider is gone.
    pub fn choose(self) -> KeyChoice {
        let is_own_key_wanted = self.is_own_key_usable && !self.uses_instance;
        if self.are_own_keys_allowed && is_own_key_wanted {
            KeyChoice::Of(KeyOwner::Own)
        } else if self.is_instance_usable {
            KeyChoice::Of(KeyOwner::Instance)
        } else {
            KeyChoice::Nobody {
                can_use_own_key: self.are_own_keys_allowed,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const OWN: KeyChoice = KeyChoice::Of(KeyOwner::Own);
    const INSTANCE: KeyChoice = KeyChoice::Of(KeyOwner::Instance);
    const COULD_SET_ONE: KeyChoice = KeyChoice::Nobody {
        can_use_own_key: true,
    };
    const NOTHING: KeyChoice = KeyChoice::Nobody {
        can_use_own_key: false,
    };

    // AC: AI-13.3, AI-13.4, AI-13.5
    #[test]
    fn ai_13_4_whose_key_is_used_in_every_situation() {
        // An own key that works, the switch to the instance, a provider of the instance, own keys allowed.
        for (situation, expected) in [
            ([true, false, true, true], OWN),
            ([true, false, false, true], OWN),
            ([true, true, true, true], INSTANCE),
            ([true, true, false, true], COULD_SET_ONE),
            ([false, false, true, true], INSTANCE),
            ([false, false, false, true], COULD_SET_ONE),
            ([false, true, true, true], INSTANCE),
            ([false, true, false, true], COULD_SET_ONE),
            ([true, false, true, false], INSTANCE),
            ([true, false, false, false], NOTHING),
            ([true, true, true, false], INSTANCE),
            ([true, true, false, false], NOTHING),
            ([false, false, true, false], INSTANCE),
            ([false, false, false, false], NOTHING),
            ([false, true, true, false], INSTANCE),
            ([false, true, false, false], NOTHING),
        ] {
            let [
                is_own_key_usable,
                uses_instance,
                is_instance_usable,
                are_own_keys_allowed,
            ] = situation;
            let choice = KeySituation {
                is_own_key_usable,
                uses_instance,
                is_instance_usable,
                are_own_keys_allowed,
            }
            .choose();
            assert_eq!(choice, expected, "{situation:?}");
        }
    }
}
