//! The levels a person can have on a diagram, and the one rule that refuses a level that is too low.

use serde::Serialize;

use crate::error::AppError;
use crate::features::diagrams::service::diagram_not_found;

/// The message a level that is too low answers with.
pub const LEVEL_TOO_LOW_MESSAGE: &str = "Your access to this diagram does not allow this.";

/// What a person may do with a diagram. Each level includes the ones before it, so the order of the
/// variants is the order of the levels. A person without any has `None`, which is lower than all.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AccessLevel {
    /// Open the diagram, its docs, thumbnail and versions, and star it (row A1).
    View,
    /// Also take part in its discussions (row A2).
    Comment,
    /// Also change it and tag versions (row A3).
    Edit,
    /// Also decide who has access, and delete it (row A4).
    Admin,
}

impl AccessLevel {
    /// The level as the API and the database write it.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::View => "view",
            Self::Comment => "comment",
            Self::Edit => "edit",
            Self::Admin => "admin",
        }
    }

    /// The level this text names, `None` for any other text.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::View, Self::Comment, Self::Edit, Self::Admin]
            .into_iter()
            .find(|level| level.as_str() == text)
    }
}

/// Who asks for something on a diagram and the level it needs. A write takes one and judges it in
/// its own transaction, so access that ends in between never lets the write through.
#[derive(Clone, Copy, Debug)]
pub struct LevelCheck<'a> {
    /// The person asking.
    pub user_id: &'a str,
    /// The lowest level that may do it.
    pub needed_level: AccessLevel,
}

impl<'a> LevelCheck<'a> {
    /// A check that the person has at least `needed_level`.
    pub fn new(user_id: &'a str, needed_level: AccessLevel) -> Self {
        Self {
            user_id,
            needed_level,
        }
    }

    /// Answers the person's level when it is high enough. Without any level the diagram answers as
    /// a missing one, 404 `not_found`; a level that is too low answers 403 `forbidden`.
    pub fn judge(&self, level: Option<AccessLevel>) -> Result<AccessLevel, AppError> {
        let level = level.ok_or_else(diagram_not_found)?;
        if level < self.needed_level {
            return Err(AppError::Forbidden {
                message: LEVEL_TOO_LOW_MESSAGE,
            });
        }
        Ok(level)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LEVELS_FROM_LOWEST: [AccessLevel; 4] = [
        AccessLevel::View,
        AccessLevel::Comment,
        AccessLevel::Edit,
        AccessLevel::Admin,
    ];

    // AC: TM-03.2
    #[test]
    fn tm_03_2_each_level_includes_the_ones_before_it() {
        for (needed_rank, needed_level) in LEVELS_FROM_LOWEST.into_iter().enumerate() {
            let check = LevelCheck::new("ada", needed_level);
            assert!(
                matches!(check.judge(None), Err(AppError::NotFound { .. })),
                "no level, {needed_level:?} needed"
            );
            for (rank, level) in LEVELS_FROM_LOWEST.into_iter().enumerate() {
                match check.judge(Some(level)) {
                    Ok(judged_level) => {
                        assert!(rank >= needed_rank, "{level:?} for {needed_level:?}");
                        assert_eq!(judged_level, level);
                    }
                    Err(error) => {
                        assert!(rank < needed_rank, "{level:?} for {needed_level:?}");
                        assert!(matches!(error, AppError::Forbidden { .. }));
                    }
                }
            }
        }
    }

    // AC: TM-03.3
    #[test]
    fn tm_03_3_a_level_is_written_and_read_by_one_name() {
        for level in LEVELS_FROM_LOWEST {
            assert_eq!(AccessLevel::parse(level.as_str()), Some(level));
            assert_eq!(
                serde_json::to_value(level).expect("a level is written"),
                level.as_str()
            );
        }
        assert_eq!(AccessLevel::parse("none"), None);
    }
}
