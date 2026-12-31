//! The id a photo is read by (decision D40).

use crate::error::AppError;

/// How many characters an avatar id has: 16 bytes as hexadecimal text.
pub const AVATAR_ID_LENGTH: usize = 32;

/// The random id of one photo. It tells nothing about the account, and a new photo gets a new one.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AvatarId(String);

impl AvatarId {
    /// A new random id.
    pub fn generate() -> Result<Self, AppError> {
        let mut random_bytes = [0_u8; AVATAR_ID_LENGTH / 2];
        getrandom::fill(&mut random_bytes)
            .map_err(|_| AppError::internal("the operating system gave no random bytes"))?;
        Ok(Self(format!("{:032x}", u128::from_be_bytes(random_bytes))))
    }

    /// The id a request names, `None` when the text cannot be one, so it never reaches the database.
    pub fn parse(text: &str) -> Option<Self> {
        let is_avatar_id = text.len() == AVATAR_ID_LENGTH
            && text
                .bytes()
                .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
        is_avatar_id.then(|| Self(text.to_owned()))
    }

    /// The id as addresses and the database hold it.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // AC: AC-07.5
    #[test]
    fn ac_07_5_a_new_id_is_well_formed_and_never_the_last_one() {
        let first = AvatarId::generate().expect("the system gives random bytes");
        let second = AvatarId::generate().expect("the system gives random bytes");
        assert_ne!(first, second);
        assert_eq!(AvatarId::parse(first.as_str()), Some(first));
    }

    // AC: AC-07.5
    #[test]
    fn ac_07_5_a_text_that_cannot_be_an_id_is_none() {
        let too_long = "a".repeat(AVATAR_ID_LENGTH + 1);
        let upper_case = "A".repeat(AVATAR_ID_LENGTH);
        let with_a_sign = format!("+{}", "0".repeat(AVATAR_ID_LENGTH - 1));
        for text in ["", "abc", &too_long, &upper_case, &with_a_sign] {
            assert_eq!(AvatarId::parse(text), None, "{text:?}");
        }
    }
}
