//! One page of the list of accounts (SV-10.1). Searching and sorting are done here and not by the
//! database: SQLite's `lower` knows only the letters of ASCII, and PostgreSQL sorts text by the
//! collation it was set up with.

use serde::Deserialize;
use uuid::Uuid;

use super::instance_role::InstanceRole;
use super::repository::ListedUser;
use crate::error::AppError;
use crate::features::audit::filter::CURSOR_INVALID;

/// How many accounts a page has.
pub const PAGE_USER_COUNT: usize = 50;

/// Between the id and the name in the text of a cursor. No id has one.
const SEPARATOR: char = '_';

/// The query of the list, as it was sent.
#[derive(Clone, Debug, Default, Deserialize)]
pub struct UserListQuery {
    /// Where the page before ended.
    pub cursor: Option<String>,
    /// A part of the name or the email, compared without case.
    pub search: Option<String>,
}

/// A place in the list: by the name in lower case, character by character, and of two people with one
/// name by the id. An account that is gone or renamed meanwhile still leaves its place.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
struct UserCursor {
    lowercase_name: String,
    user_id: String,
}

impl UserCursor {
    fn of(user: &ListedUser) -> Self {
        Self {
            lowercase_name: user.name.to_lowercase(),
            user_id: user.id.clone(),
        }
    }

    fn to_text(&self) -> String {
        format!("{}{SEPARATOR}{}", self.user_id, self.lowercase_name)
    }

    fn parse(text: &str) -> Option<Self> {
        let (user_id, lowercase_name) = text.split_once(SEPARATOR)?;
        Some(Self {
            lowercase_name: lowercase_name.to_owned(),
            user_id: Uuid::parse_str(user_id).ok()?.to_string(),
        })
    }
}

/// One page of the list.
#[derive(Debug, PartialEq, Eq)]
pub struct UserPage {
    /// The accounts, by name.
    pub users: Vec<ListedUser>,
    /// What the next page is asked for with, `None` on the last one.
    pub next_cursor: Option<String>,
    /// The one admin who is not suspended, `None` while there are more: whatever the page shows, what
    /// takes an admin away is refused for them (SV-10.4).
    pub last_admin_id: Option<String>,
}

/// The id of the only admin who is not suspended, `None` when there is another.
fn last_admin_id(users: &[ListedUser]) -> Option<String> {
    let mut working_admins = users.iter().filter(|user| {
        InstanceRole::parse(&user.role) == Some(InstanceRole::Admin) && !user.is_suspended
    });
    let first = working_admins.next()?;
    working_admins.next().is_none().then(|| first.id.clone())
}

impl UserListQuery {
    /// The page this query asks for out of all accounts; 422 `invalid_fields` for a cursor that is none.
    pub fn page_of(&self, mut users: Vec<ListedUser>) -> Result<UserPage, AppError> {
        let cursor = match self.cursor.as_deref() {
            Some(text) => Some(
                UserCursor::parse(text)
                    .ok_or_else(|| AppError::InvalidFields(vec![CURSOR_INVALID]))?,
            ),
            None => None,
        };
        let last_admin_id = last_admin_id(&users);
        let search = self.search.as_deref().unwrap_or("").trim().to_lowercase();
        users.retain(|user| {
            user.name.to_lowercase().contains(&search)
                || user.email.to_lowercase().contains(&search)
        });
        users.sort_by_cached_key(UserCursor::of);
        if let Some(cursor) = cursor {
            let start = users.partition_point(|user| UserCursor::of(user) <= cursor);
            users.drain(..start);
        }
        let has_next_page = users.len() > PAGE_USER_COUNT;
        users.truncate(PAGE_USER_COUNT);
        let next_cursor = users
            .last()
            .filter(|_| has_next_page)
            .map(|user| UserCursor::of(user).to_text());
        Ok(UserPage {
            users,
            next_cursor,
            last_admin_id,
        })
    }
}

#[cfg(test)]
mod tests {
    use time::OffsetDateTime;

    use super::*;

    fn user(number: usize, name: &str) -> ListedUser {
        ListedUser {
            id: format!("0193b8a0-0000-7000-8000-{number:012}"),
            name: name.to_owned(),
            email: format!("person{number}@example.com"),
            role: "member".to_owned(),
            is_suspended: false,
            created_at: OffsetDateTime::UNIX_EPOCH,
            last_sign_in_at: None,
            avatar_id: None,
        }
    }

    fn query(cursor: Option<String>, search: &str) -> UserListQuery {
        UserListQuery {
            cursor,
            search: Some(search.to_owned()),
        }
    }

    fn names(page: &UserPage) -> Vec<&str> {
        page.users.iter().map(|user| user.name.as_str()).collect()
    }

    // AC: SV-10.1
    #[test]
    fn sv_10_1_the_search_and_the_order_know_no_case_outside_ascii_either() {
        let users = vec![
            user(1, "Émile"),
            user(2, "zoe"),
            user(3, "Zoe"),
            user(4, ""),
        ];
        let all = query(None, "").page_of(users.clone()).expect("a page");
        assert_eq!(names(&all), ["", "zoe", "Zoe", "Émile"]);
        for (search, expected) in [
            (" ÉMILE ", vec!["Émile"]),
            ("ZOE", vec!["zoe", "Zoe"]),
            ("PERSON4@", vec![""]),
            ("nobody", vec![]),
        ] {
            let found = query(None, search).page_of(users.clone()).expect("a page");
            assert_eq!(names(&found), expected, "{search}");
        }
    }

    // AC: SV-10.1
    #[test]
    fn sv_10_1_the_pages_follow_each_other_when_the_last_account_of_one_is_gone() {
        // The names have the separator, and each two people share one.
        let mut users: Vec<_> = (0..120)
            .map(|number| user(number, &format!("A_{:03}", number / 2)))
            .collect();
        let mut listed_ids = Vec::new();
        let mut cursor = None;
        loop {
            let page = query(cursor, "").page_of(users.clone()).expect("a page");
            listed_ids.extend(page.users.iter().map(|user| user.id.clone()));
            let Some(next_cursor) = page.next_cursor else {
                break;
            };
            assert_eq!(page.users.len(), PAGE_USER_COUNT);
            users.retain(|user| Some(&user.id) != listed_ids.last());
            cursor = Some(next_cursor);
        }
        let every_id: Vec<_> = (0..120).map(|number| user(number, "").id).collect();
        assert_eq!(listed_ids, every_id);
    }

    // AC: SV-10.4
    #[test]
    fn sv_10_4_the_page_names_the_last_admin_who_is_not_suspended() {
        let admin = |number, is_suspended| ListedUser {
            role: "admin".to_owned(),
            is_suspended,
            ..user(number, "Ada")
        };
        let last_admin = |users: Vec<ListedUser>| {
            // The search leaves none of them on the page.
            let page = query(None, "nobody").page_of(users).expect("a page");
            assert!(page.users.is_empty());
            page.last_admin_id
        };
        let first_id = user(1, "").id;
        let member = user(3, "Ben");
        assert_eq!(
            last_admin(vec![admin(1, false), admin(2, true), member.clone()]),
            Some(first_id)
        );
        assert_eq!(last_admin(vec![admin(1, false), admin(2, false)]), None);
        assert_eq!(last_admin(vec![member]), None);
    }

    // AC: SV-10.1
    #[test]
    fn sv_10_1_a_text_that_is_no_cursor_is_refused() {
        for text in ["", "ada", "ada_ada", "0193b8a0-0000-7000-8000-000000000001"] {
            let refused = query(Some(text.to_owned()), "").page_of(Vec::new());
            assert_eq!(
                refused.expect_err("no cursor").code(),
                "invalid_fields",
                "{text}"
            );
        }
    }
}
