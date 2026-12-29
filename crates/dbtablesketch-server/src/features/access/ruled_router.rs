//! Routers built from a table of rights: every route below one diagram, one team or the instance has
//! a line that says which row of decision D24's rights matrix decides who may use it, and a route
//! without one stops the server and every test before the first request.

use axum::Router;
use axum::extract::DefaultBodyLimit;
use axum::handler::Handler;
use axum::http::Method;
use axum::routing::{MethodFilter, MethodRouter, on};

use crate::features::audit::kind::AuditKind;
use crate::state::AppState;

/// One line of a table: a request and the row of the rights matrix that decides it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RuledRoute<Row> {
    /// The request's method. `GET` stands for `HEAD` too.
    pub method: Method,
    /// The path below the table's own path, empty for that path itself.
    pub path: &'static str,
    /// Who may send it.
    pub row: Row,
    /// The kinds of events it can write to the audit log (SV-12.1), one for each change;
    /// `WRITES_NO_EVENT` when it writes none.
    pub audit_kinds: &'static [AuditKind],
}

/// Builds a feature's routes below one path, each only when the table has a line for it. It takes
/// one method and its handler at a time, so no method goes in unseen.
pub struct RuledRouter<Row: 'static> {
    base_path: &'static str,
    table_name: &'static str,
    rules: &'static [RuledRoute<Row>],
    router: Router<AppState>,
}

impl<Row> RuledRouter<Row> {
    /// A router without routes that takes those of `rules` below `base_path`. `table_name` says
    /// where the table is, for whoever adds a route without a line.
    pub fn below(
        base_path: &'static str,
        table_name: &'static str,
        rules: &'static [RuledRoute<Row>],
    ) -> Self {
        Self {
            base_path,
            table_name,
            rules,
            router: Router::new(),
        }
    }

    /// Adds the route at `path` below the table's own path.
    ///
    /// # Panics
    ///
    /// When the table has no line for it, as axum's own router does on a route it cannot take.
    pub fn route<HandlerArguments, RouteHandler>(
        self,
        method: Method,
        path: &str,
        handler: RouteHandler,
    ) -> Self
    where
        RouteHandler: Handler<HandlerArguments, AppState>,
        HandlerArguments: 'static,
    {
        let method_router = on(method_filter(&method), handler);
        self.add(&method, path, method_router)
    }

    /// As [`RuledRouter::route`], with what `guard` puts in front of the handler for the line's row.
    pub fn route_behind<HandlerArguments, RouteHandler>(
        self,
        method: Method,
        path: &str,
        guard: impl FnOnce(&Row, MethodRouter<AppState>) -> MethodRouter<AppState>,
        handler: RouteHandler,
    ) -> Self
    where
        RouteHandler: Handler<HandlerArguments, AppState>,
        HandlerArguments: 'static,
    {
        let row = self.row_of(&method, path);
        let method_router = guard(row, on(method_filter(&method), handler));
        self.add(&method, path, method_router)
    }

    /// As [`RuledRouter::route`], for a request whose body has a limit of its own.
    pub fn route_with_body_limit<HandlerArguments, RouteHandler>(
        self,
        method: Method,
        path: &str,
        body_limit_bytes: usize,
        handler: RouteHandler,
    ) -> Self
    where
        RouteHandler: Handler<HandlerArguments, AppState>,
        HandlerArguments: 'static,
    {
        let method_router =
            on(method_filter(&method), handler).layer(DefaultBodyLimit::max(body_limit_bytes));
        self.add(&method, path, method_router)
    }

    /// The row of the first line for this request.
    fn row_of(&self, method: &Method, path: &str) -> &'static Row {
        let rules = self.rules;
        let rule = rules
            .iter()
            .find(|rule| rule.method == *method && rule.path == path);
        match rule {
            Some(rule) => &rule.row,
            None => panic!(
                "{method} {}{path} has no row in {}",
                self.base_path, self.table_name
            ),
        }
    }

    fn add(self, method: &Method, path: &str, method_router: MethodRouter<AppState>) -> Self {
        self.row_of(method, path);
        let router = self
            .router
            .route(&format!("{}{path}", self.base_path), method_router);
        Self { router, ..self }
    }

    /// The routes, to merge with the feature's others.
    pub fn into_router(self) -> Router<AppState> {
        self.router
    }
}

fn method_filter(method: &Method) -> MethodFilter {
    MethodFilter::try_from(method.clone()).expect("the table has only methods axum routes")
}

/// The server's source files that hold this text, for the tests that no file writes a ruled route
/// by itself.
#[cfg(test)]
pub(crate) fn source_files_with(text: &str) -> Vec<std::path::PathBuf> {
    let source_folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    rust_files_below(&source_folder)
        .into_iter()
        .filter(|file| {
            std::fs::read_to_string(file)
                .expect("a source file is readable")
                .contains(text)
        })
        .collect()
}

#[cfg(test)]
fn rust_files_below(folder: &std::path::Path) -> Vec<std::path::PathBuf> {
    let mut rust_files = Vec::new();
    for entry in std::fs::read_dir(folder).expect("a source folder is readable") {
        let path = entry.expect("a folder entry is readable").path();
        if path.is_dir() {
            rust_files.extend(rust_files_below(&path));
        } else if path.extension().is_some_and(|extension| extension == "rs") {
            rust_files.push(path);
        }
    }
    rust_files
}
