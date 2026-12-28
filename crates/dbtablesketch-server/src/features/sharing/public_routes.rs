//! The table of every API route that shows a diagram without asking for a session: those that take a
//! share id (decision D21) and the one that takes the token of a private embed. The routers of these
//! paths are built from it by [`PublicRouter`], so a route without a line stops the server and every
//! test before the first request. `tests/discussions_in_public.rs` sends each line's request and
//! finds nothing about discussions in the answers (DS-07.1).

use axum::http::Method;

use crate::features::access::ruled_router::{RuledRoute, RuledRouter};
use crate::features::audit::kind::WRITES_NO_EVENT;

/// What a request of the table has in place of a session.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PublicKey {
    /// The share id of a public diagram, in the path.
    ShareId,
    /// The token of a private embed, in the `Authorization` header (SH-05.5).
    EmbedToken,
}

/// A public diagram as it was last saved (SH-01.2).
pub const SHARED_DIAGRAM_PATH: &str = "/shared/{share_id}";

/// The image a public diagram's link is shown with (SH-04.3).
pub const SHARE_IMAGE_PATH: &str = "/shared/{share_id}/image.png";

/// A public diagram's versions (VH-06.2).
pub const SHARED_VERSIONS_PATH: &str = "/shared/{share_id}/versions";

/// One version of a public diagram with its document (VH-06.2).
pub const SHARED_VERSION_PATH: &str = "/shared/{share_id}/versions/{version_id}";

/// The diagram the token of a private embed reads (SH-05.5).
pub const EMBEDDED_DIAGRAM_PATH: &str = "/embedded-diagrams/{diagram_id}";

/// One line of the table, its path under `/api`.
pub type PublicRoute = RuledRoute<PublicKey>;

const fn read(path: &'static str, key: PublicKey) -> PublicRoute {
    PublicRoute {
        method: Method::GET,
        path,
        row: key,
        audit_kinds: WRITES_NO_EVENT,
    }
}

/// Every route that shows a diagram without a session.
pub const PUBLIC_ROUTES: &[PublicRoute] = &[
    read(SHARED_DIAGRAM_PATH, PublicKey::ShareId),
    read(SHARE_IMAGE_PATH, PublicKey::ShareId),
    read(SHARED_VERSIONS_PATH, PublicKey::ShareId),
    read(SHARED_VERSION_PATH, PublicKey::ShareId),
    read(EMBEDDED_DIAGRAM_PATH, PublicKey::EmbedToken),
];

/// Builds a feature's routes without a session, each only when the table has a line for it.
pub type PublicRouter = RuledRouter<PublicKey>;

impl PublicRouter {
    /// A router without routes that takes those of `routes`, which is [`PUBLIC_ROUTES`] outside
    /// tests.
    pub fn from_public_routes(routes: &'static [PublicRoute]) -> Self {
        Self::below(
            "",
            "PUBLIC_ROUTES (features/sharing/public_routes.rs)",
            routes,
        )
    }
}

#[cfg(test)]
mod tests {
    use std::path::Path;

    use super::*;
    use crate::features::access::ruled_router::source_files_with;

    async fn answer_nothing() {}

    // AC: DS-07.1
    #[test]
    #[should_panic(expected = "GET /shared/{share_id} has no row in PUBLIC_ROUTES")]
    fn ds_07_1_a_route_whose_line_is_missing_is_refused() {
        let routes_without_the_diagram = &PUBLIC_ROUTES[1..];
        let _ = PublicRouter::from_public_routes(routes_without_the_diagram).route(
            Method::GET,
            SHARED_DIAGRAM_PATH,
            answer_nothing,
        );
    }

    // AC: DS-07.1
    #[test]
    fn ds_07_1_no_other_file_writes_a_route_without_a_session() {
        // Each in two pieces, so these lines are not among those it looks for.
        for route_text in [
            ["\"/shared", "/"].concat(),
            ["\"/embedded-diagrams", "/"].concat(),
        ] {
            assert_eq!(
                source_files_with(&route_text),
                [Path::new(env!("CARGO_MANIFEST_DIR"))
                    .join("src")
                    .join("features")
                    .join("sharing")
                    .join("public_routes.rs")],
                "routes without a session are added with PublicRouter"
            );
        }
    }
}
