/**
 * Whether the server under test is built as it is published (platforms-server.yml): without the design
 * preview and without what else only builds with the preview give the tests (DR-08.6).
 */
export const isServerPublished = process.env.E2E_SERVER_IS_PUBLISHED === "true";
