# The digest of a patch

`blog.json` has a `document`, the operations (`ops`) of a patch for it and the
`digest` that `patch.review` answers (`docs/plans/09-core-interface.md`, Tools):
SHA-256 of the text described there, worked out outside the core.

Applying a proposal compares the digest of the app's core with the one of the
server's (PR-05.4), so every build of the core has to make this very one. A
dependency that turns on `preserve_order` of `serde_json` would change it.

- Core: `crates/dbtablesketch-core/tests/patch_review_digest.rs`
- Server: `crates/dbtablesketch-server/tests/proposal_digest.rs`
- WebAssembly, and the core once more: the check "PR-03.5 patch.review lists ..."
  in `packages/core-protocol/conformance/checks/patch-checks.ts`

A new digest means that a review open in a browser during an upgrade has to be
read again before it can be applied. Do not change it to make a test pass.
