//! Who may move a diagram to another place (DM-06.4), decided from what a move reads. It is pure, and
//! the move judges it in its own transaction, with both places locked.

use crate::error::AppError;
use crate::features::access::level::{AccessLevel, LEVEL_TOO_LOW_MESSAGE, LevelCheck};
use crate::features::teams::role::{TeamRole, team_not_found};

/// The message of the 403 for somebody whose admin level on a team's diagram is only a grant.
pub const MOVE_OUT_REFUSED_MESSAGE: &str =
    "Only an owner or admin of the team can move its diagrams to another place.";

/// Who moves a diagram, and where to.
#[derive(Clone, Copy, Debug)]
pub struct MoveCheck<'a> {
    /// The person who asks.
    pub user_id: &'a str,
    /// The team the diagram goes to, `None` for the person's own diagrams.
    pub target_team_id: Option<&'a str>,
}

/// What decides a move: where the diagram is, and what the person is to it and to the two places.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MoverStanding {
    /// The person's level on the diagram, `None` for none.
    pub level: Option<AccessLevel>,
    /// Whose own diagram it is, `None` in a team.
    pub owner_user_id: Option<String>,
    /// The team it is in, `None` for a person's own.
    pub team_id: Option<String>,
    /// The person's role in the team it is in.
    pub role: Option<TeamRole>,
    /// The person's role in the team it goes to.
    pub target_role: Option<TeamRole>,
}

/// What a move that is allowed has to do.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum MoveDecision {
    /// Nothing: the diagram is in that place.
    AlreadyThere,
    /// Change the place.
    Move,
}

/// What a move would do, for the person to read before it (DM-06.5).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct MoveOutlook {
    /// How many people beside the one who moves it could not open the diagram any more.
    pub losing_access_count: i64,
    /// Whether the diagram has a public link, which stays.
    pub is_public: bool,
    /// How many discussions go with it, open and resolved (DS-06.7).
    pub thread_count: i64,
    /// How many canvas threads go with it, open and resolved (DS-12.6).
    pub canvas_thread_count: i64,
    /// How many proposals go with it, open and closed (PR-01.5).
    pub proposal_count: i64,
}

impl MoveCheck<'_> {
    /// Allows the move or refuses it, in this order: 404 `not_found` without a level on the diagram,
    /// 403 `forbidden` for whoever may not take it out of its place (rows A4 and A5), and the 404 of
    /// a team that does not exist when the person is not in the target team.
    pub fn judge(&self, standing: &MoverStanding) -> Result<MoveDecision, AppError> {
        LevelCheck::new(self.user_id, AccessLevel::Admin).judge(standing.level)?;
        if standing.team_id.is_some() {
            if standing.role < Some(TeamRole::Admin) {
                return Err(AppError::Forbidden {
                    message: MOVE_OUT_REFUSED_MESSAGE,
                });
            }
        } else if standing.owner_user_id.as_deref() != Some(self.user_id) {
            return Err(AppError::Forbidden {
                message: LEVEL_TOO_LOW_MESSAGE,
            });
        }
        if standing.team_id.as_deref() == self.target_team_id {
            return Ok(MoveDecision::AlreadyThere);
        }
        if self.target_team_id.is_some() && standing.target_role.is_none() {
            return Err(team_not_found());
        }
        Ok(MoveDecision::Move)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const EVERY_LEVEL: [Option<AccessLevel>; 5] = [
        None,
        Some(AccessLevel::View),
        Some(AccessLevel::Comment),
        Some(AccessLevel::Edit),
        Some(AccessLevel::Admin),
    ];

    const EVERY_ROLE: [Option<TeamRole>; 4] = [
        None,
        Some(TeamRole::Member),
        Some(TeamRole::Admin),
        Some(TeamRole::Owner),
    ];

    fn judge(
        target_team_id: Option<&str>,
        standing: &MoverStanding,
    ) -> Result<MoveDecision, &'static str> {
        MoveCheck {
            user_id: "ada",
            target_team_id,
        }
        .judge(standing)
        .map_err(|error| error.code())
    }

    fn personal(owner_user_id: &str, level: Option<AccessLevel>) -> MoverStanding {
        MoverStanding {
            level,
            owner_user_id: Some(owner_user_id.to_owned()),
            team_id: None,
            role: None,
            target_role: Some(TeamRole::Member),
        }
    }

    fn in_shop(level: Option<AccessLevel>, role: Option<TeamRole>) -> MoverStanding {
        MoverStanding {
            level,
            owner_user_id: None,
            team_id: Some("shop".to_owned()),
            role,
            target_role: Some(TeamRole::Member),
        }
    }

    // AC: DM-06.4
    #[test]
    fn dm_06_4_a_personal_diagram_is_moved_by_its_owner_alone() {
        for level in EVERY_LEVEL {
            let expected = match level {
                None => "not_found",
                Some(_) => "forbidden",
            };
            for target_team_id in [Some("shop"), None] {
                assert_eq!(
                    judge(target_team_id, &personal("grace", level)),
                    Err(expected),
                    "{level:?} to {target_team_id:?}"
                );
            }
        }
        let own = personal("ada", Some(AccessLevel::Admin));
        assert_eq!(judge(Some("shop"), &own), Ok(MoveDecision::Move));
        assert_eq!(judge(None, &own), Ok(MoveDecision::AlreadyThere));
    }

    // AC: DM-06.4
    #[test]
    fn dm_06_4_a_teams_diagram_is_moved_by_its_owners_and_admins_alone() {
        for level in EVERY_LEVEL {
            for role in EVERY_ROLE {
                let is_allowed = level == Some(AccessLevel::Admin) && role >= Some(TeamRole::Admin);
                for (target_team_id, decision) in [
                    (None, MoveDecision::Move),
                    (Some("lab"), MoveDecision::Move),
                    (Some("shop"), MoveDecision::AlreadyThere),
                ] {
                    let expected = match level {
                        None => Err("not_found"),
                        Some(_) if is_allowed => Ok(decision),
                        Some(_) => Err("forbidden"),
                    };
                    assert_eq!(
                        judge(target_team_id, &in_shop(level, role)),
                        expected,
                        "{level:?}, {role:?} to {target_team_id:?}"
                    );
                }
            }
        }
    }

    // AC: DM-06.4
    #[test]
    fn dm_06_4_a_team_the_mover_is_not_in_is_missing_but_only_to_who_may_move() {
        let outside = |standing: MoverStanding| MoverStanding {
            target_role: None,
            ..standing
        };
        let admin = Some(AccessLevel::Admin);
        for (standing, expected) in [
            (personal("ada", admin), "not_found"),
            (in_shop(admin, Some(TeamRole::Owner)), "not_found"),
            (in_shop(admin, Some(TeamRole::Member)), "forbidden"),
            (personal("grace", Some(AccessLevel::View)), "forbidden"),
        ] {
            assert_eq!(judge(Some("lab"), &outside(standing)), Err(expected));
        }
        // Their own diagrams are a place everybody has.
        let owned = outside(in_shop(admin, Some(TeamRole::Owner)));
        assert_eq!(judge(None, &owned), Ok(MoveDecision::Move));
    }
}
