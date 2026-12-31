//! Who may change an account, and the rule that an instance never loses its last admin (SV-10.4,
//! AC-02.5). Both are pure, and each write judges them in its own transaction: the role that was read
//! at the start of the request may be gone by then.

use super::instance_role::InstanceRole;
use crate::error::AppError;
use crate::features::instance::service::admin_required;

/// What an account is at the moment a change of it is judged.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct AccountStanding {
    /// The person's id.
    pub user_id: String,
    /// Their role on the instance.
    pub role: InstanceRole,
    /// Whether the account is suspended.
    pub is_suspended: bool,
}

impl AccountStanding {
    /// Whether the person can do an admin's work: a suspended admin cannot sign in.
    fn is_working_admin(&self) -> bool {
        self.role == InstanceRole::Admin && !self.is_suspended
    }
}

/// What the admin does to an account.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum AccountChange {
    /// Gives it this role.
    SetRole(InstanceRole),
    /// Suspends it, or lets the person sign in again.
    SetSuspended(bool),
    /// Deletes it, which nobody does to their own here (SV-10.5).
    Delete,
}

/// Judges whether the person may do an admin's work now: 401 for somebody whose own account is gone or
/// suspended, 403 `forbidden` for no admin.
pub fn judge_asking_admin(
    admin_user_id: &str,
    accounts: &[AccountStanding],
) -> Result<(), AppError> {
    let asking = find_account(admin_user_id, accounts)
        .filter(|account| !account.is_suspended)
        .ok_or(AppError::Unauthenticated)?;
    if !asking.is_working_admin() {
        return Err(admin_required());
    }
    Ok(())
}

/// Judges a change of the account `user_id` by the person `admin_user_id`, and answers what the account
/// is before it, `None` when it is that already and nothing is to be done. `accounts` holds both and
/// every admin who is not suspended, as far as they exist. The refusals, in order: those of
/// [`judge_asking_admin`], 404 for no such account, 409 `last_admin`, 409 `own_account`.
pub fn judge_account_change<'a>(
    admin_user_id: &str,
    user_id: &str,
    change: AccountChange,
    accounts: &'a [AccountStanding],
) -> Result<Option<&'a AccountStanding>, AppError> {
    judge_asking_admin(admin_user_id, accounts)?;
    let account = find_account(user_id, accounts).ok_or_else(account_not_found)?;
    let (is_so_already, takes_an_admin) = match change {
        AccountChange::SetRole(role) => (account.role == role, role != InstanceRole::Admin),
        AccountChange::SetSuspended(is_suspended) => {
            (account.is_suspended == is_suspended, is_suspended)
        }
        AccountChange::Delete => (false, true),
    };
    if is_so_already {
        return Ok(None);
    }
    if takes_an_admin {
        ensure_an_admin_stays(user_id, accounts)?;
    }
    if change == AccountChange::Delete && user_id == admin_user_id {
        return Err(AppError::OwnAccount);
    }
    Ok(Some(account))
}

/// Judges whether the person `admin_user_id` may remove the photo of the account `user_id` (AC-07.7): the
/// refusals of [`judge_asking_admin`], then 404 for no such account. `accounts` holds both, as far as
/// they exist.
pub fn judge_photo_removal(
    admin_user_id: &str,
    user_id: &str,
    accounts: &[AccountStanding],
) -> Result<(), AppError> {
    judge_asking_admin(admin_user_id, accounts)?;
    find_account(user_id, accounts)
        .map(|_| ())
        .ok_or_else(account_not_found)
}

/// 409 `last_admin` when the person is the last admin who is not suspended, so that they can be neither
/// demoted, nor suspended, nor deleted. `accounts` holds every such admin.
pub fn ensure_an_admin_stays(user_id: &str, accounts: &[AccountStanding]) -> Result<(), AppError> {
    let (own_account, others): (Vec<_>, Vec<_>) = accounts
        .iter()
        .filter(|account| account.is_working_admin())
        .partition(|account| account.user_id == user_id);
    if !own_account.is_empty() && others.is_empty() {
        return Err(AppError::LastAdmin);
    }
    Ok(())
}

/// The 404 for an id no account has.
pub fn account_not_found() -> AppError {
    AppError::NotFound {
        message: "There is no such account.".to_owned(),
    }
}

fn find_account<'a>(user_id: &str, accounts: &'a [AccountStanding]) -> Option<&'a AccountStanding> {
    accounts.iter().find(|account| account.user_id == user_id)
}

#[cfg(test)]
mod tests {
    use super::*;

    const ADA: &str = "ada";
    const GRACE: &str = "grace";

    const DEMOTE: AccountChange = AccountChange::SetRole(InstanceRole::Member);
    const PROMOTE: AccountChange = AccountChange::SetRole(InstanceRole::Admin);
    const SUSPEND: AccountChange = AccountChange::SetSuspended(true);
    const UNSUSPEND: AccountChange = AccountChange::SetSuspended(false);

    fn account(user_id: &str, role: InstanceRole, is_suspended: bool) -> AccountStanding {
        AccountStanding {
            user_id: user_id.to_owned(),
            role,
            is_suspended,
        }
    }

    /// `changed`, `nothing` or the code of the refusal, for Ada's change of Grace's or her own account.
    fn outcome(user_id: &str, change: AccountChange, accounts: &[AccountStanding]) -> &'static str {
        match judge_account_change(ADA, user_id, change, accounts) {
            Ok(Some(_)) => "changed",
            Ok(None) => "nothing",
            Err(error) => error.code(),
        }
    }

    // AC: SV-10.4
    #[test]
    fn sv_10_4_the_last_admin_who_is_not_suspended_stays() {
        use InstanceRole::{Admin, Member};
        for (grace_role, is_grace_suspended, expected) in [
            (Member, false, "last_admin"),
            (Admin, true, "last_admin"),
            (Admin, false, "changed"),
        ] {
            let accounts = [
                account(ADA, Admin, false),
                account(GRACE, grace_role, is_grace_suspended),
            ];
            let case = format!("Grace is {grace_role:?}, suspended: {is_grace_suspended}");
            assert_eq!(outcome(ADA, DEMOTE, &accounts), expected, "{case}");
            assert_eq!(outcome(ADA, SUSPEND, &accounts), expected, "{case}");
            assert_eq!(
                ensure_an_admin_stays(ADA, &accounts).is_err(),
                expected == "last_admin",
                "{case}"
            );
            assert!(is_grace_suspended || outcome(GRACE, SUSPEND, &accounts) == "changed");
        }
    }

    // AC: SV-10.4
    #[test]
    fn sv_10_4_a_suspended_admin_can_be_demoted_and_a_member_deleted() {
        let accounts = [
            account(ADA, InstanceRole::Admin, false),
            account(GRACE, InstanceRole::Admin, true),
        ];
        assert_eq!(outcome(GRACE, DEMOTE, &accounts), "changed");
        assert_eq!(outcome(GRACE, UNSUSPEND, &accounts), "changed");
        assert!(ensure_an_admin_stays(GRACE, &accounts).is_ok());
        assert!(ensure_an_admin_stays("nobody", &accounts).is_ok());
    }

    // AC: SV-10.5
    #[test]
    fn sv_10_5_an_admin_deletes_every_account_but_their_own() {
        use InstanceRole::{Admin, Member};
        let ada = account(ADA, Admin, false);
        for (grace_role, is_grace_suspended, own_outcome) in [
            (Member, false, "last_admin"),
            (Admin, true, "last_admin"),
            (Admin, false, "own_account"),
        ] {
            let accounts = [ada.clone(), account(GRACE, grace_role, is_grace_suspended)];
            assert_eq!(outcome(GRACE, AccountChange::Delete, &accounts), "changed");
            assert_eq!(outcome(ADA, AccountChange::Delete, &accounts), own_outcome);
        }
        assert_eq!(
            outcome("nobody", AccountChange::Delete, &[ada]),
            "not_found"
        );
    }

    // AC: SV-10.1, SV-10.4
    #[test]
    fn sv_10_4_who_asks_is_judged_before_what_they_ask() {
        use InstanceRole::{Admin, Member};
        let grace = account(GRACE, Admin, false);
        for (ada, expected) in [
            (None, "unauthenticated"),
            (Some(account(ADA, Admin, true)), "unauthenticated"),
            (Some(account(ADA, Member, false)), "forbidden"),
        ] {
            let accounts: Vec<_> = ada.into_iter().chain([grace.clone()]).collect();
            for user_id in [GRACE, "nobody"] {
                assert_eq!(outcome(user_id, DEMOTE, &accounts), expected);
            }
        }
        let accounts = [account(ADA, Admin, false), grace];
        assert_eq!(outcome("nobody", SUSPEND, &accounts), "not_found");
        assert_eq!(outcome(GRACE, PROMOTE, &accounts), "nothing");
        assert_eq!(outcome(GRACE, UNSUSPEND, &accounts), "nothing");
    }
}
