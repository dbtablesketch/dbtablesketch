# The published schemas of OpenAPI 3.1

`openapi_document.rs` checks `openapi/v1.json` with these files, since CI has no network for them.
They are byte for byte what the OpenAPI Initiative publishes, read 2026-12-29:

| File | Published at |
| --- | --- |
| `schema.json` | https://spec.openapis.org/oas/3.1/schema/2026-11-05 |
| `schema-base.json` | https://spec.openapis.org/oas/3.1/schema-base/2026-11-05 |
| `dialect.json` | https://spec.openapis.org/oas/3.1/dialect/2024-11-10 |
| `meta.json` | https://spec.openapis.org/oas/3.1/meta/2024-11-10 |

Their license is Apache-2.0, in `LICENSE` as https://github.com/OAI/spec.openapis.org has it.
