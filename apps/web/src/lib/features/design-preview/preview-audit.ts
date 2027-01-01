// The sample audit logs of the design preview (SV-12.7), kept in the page: 120 events each, with every
// kind the log can have. The filters work as the server's do.
import type { AuditLogPorts } from "#lib/features/audit/audit-log-state.svelte.ts";
import { auditKindsOf, type AuditKind } from "#lib/features/audit/describe-audit-event.ts";
import type {
  AuditEvent,
  AuditFilter,
  AuditLogName,
  AuditPerson,
} from "#lib/server-api/audit-client.ts";
import { AuthRequestError } from "#lib/server-api/server-api-request.ts";

import { previewTeamName } from "./preview-team.ts";

const previewId = (number: number) =>
  `0193c2a0-0000-7000-8000-${number.toString().padStart(12, "0")}`;

const ada: AuditPerson = { id: previewId(1), name: "Ada Admin" };
const bea: AuditPerson = { id: previewId(2), name: "Bea Member" };
const cleo: AuditPerson = { id: previewId(3), name: "Cleo Example" };
const gustav: AuditPerson = { id: previewId(4), name: "Gustav Guest" };
const deletedPerson: AuditPerson = { id: previewId(5), name: null };

const team = { type: "team", id: previewId(10), name: previewTeamName, isDeleted: false };
const shopDiagram = { type: "diagram", id: previewId(20), name: "Orders", isDeleted: false };
const deletedDiagram = { type: "diagram", id: previewId(21), name: null, isDeleted: true };
const backendGroup = { type: "group", id: previewId(30), name: "Backend", isDeleted: false };
const pendingInvitation = {
  type: "invitation",
  id: previewId(40),
  name: "dan@example.com",
  isDeleted: false,
};
const usedInvitation = { ...pendingInvitation, id: previewId(41), name: null, isDeleted: true };
const apiToken = { type: "api_token", id: previewId(50), name: null, isDeleted: false };
const scriptToken = { name: "Schema script", scope: "read", expires_at: "2027-03-13T09:30:00Z" };
const setting = (key: string) => ({ type: "setting", id: key, name: null, isDeleted: false });
const account = (person: AuditPerson) => ({
  type: "user",
  ...person,
  isDeleted: person.name === null,
});

type SampleEvent = Pick<AuditEvent, "person" | "subject"> & Partial<AuditEvent>;

const sampleEvents: Record<AuditKind, SampleEvent[]> = {
  team_renamed: [
    { person: ada, subject: team, details: { name: { old: "Shop", new: previewTeamName } } },
  ],
  member_joined: [
    { person: bea, subject: account(bea), details: { role: { old: null, new: "member" } } },
    {
      person: bea,
      subject: account(bea),
      details: { role: { old: null, new: "member" }, way: "provider" },
    },
  ],
  member_role_changed: [
    { person: ada, subject: account(cleo), details: { role: { old: "member", new: "admin" } } },
    { person: ada, subject: account(ada), details: { role: { old: "admin", new: "owner" } } },
    {
      person: bea,
      subject: account(bea),
      details: { role: { old: "member", new: "admin" }, way: "provider" },
    },
  ],
  member_removed: [
    {
      person: ada,
      subject: account(deletedPerson),
      details: { role: { old: "member", new: null } },
    },
  ],
  member_left: [
    { person: gustav, subject: account(gustav), details: { role: { old: "member", new: null } } },
    {
      person: bea,
      subject: account(bea),
      details: { role: { old: "admin", new: null }, way: "provider" },
    },
  ],
  claim_value_added: [
    {
      person: cleo,
      subject: team,
      details: { claim_value: "designers", role: { old: null, new: "member" } },
    },
  ],
  claim_value_removed: [
    {
      person: cleo,
      subject: team,
      details: { claim_value: "designers", role: { old: "member", new: null } },
    },
  ],
  group_created: [
    {
      person: cleo,
      subject: backendGroup,
      details: { name: { old: null, new: "Back" }, level: { old: null, new: "view" } },
    },
  ],
  group_changed: [
    { person: cleo, subject: backendGroup, details: { level: { old: "view", new: "edit" } } },
    { person: cleo, subject: backendGroup, details: { name: { old: "Back", new: "Backend" } } },
  ],
  group_deleted: [
    {
      person: cleo,
      subject: { ...backendGroup, id: previewId(31), name: null, isDeleted: true },
      details: { name: { old: "Design", new: null } },
    },
  ],
  group_member_added: [
    {
      person: cleo,
      subject: account(bea),
      details: { group: { id: backendGroup.id, name: "Backend" } },
    },
  ],
  group_member_removed: [
    {
      person: cleo,
      subject: account(deletedPerson),
      details: { group: { id: backendGroup.id, name: "Backend" } },
    },
  ],
  invitation_created: [
    { person: ada, subject: pendingInvitation, details: { role: { old: null, new: "member" } } },
    { person: ada, subject: usedInvitation, details: { role: { old: null, new: "admin" } } },
  ],
  invitation_revoked: [
    { person: cleo, subject: usedInvitation, details: { role: { old: "admin", new: null } } },
  ],
  api_token_created: [
    {
      person: bea,
      subject: apiToken,
      concernedPerson: bea,
      details: { api_token: scriptToken },
    },
  ],
  api_token_revoked: [
    { person: ada, subject: apiToken, concernedPerson: bea, details: { api_token: scriptToken } },
    {
      person: cleo,
      subject: apiToken,
      concernedPerson: cleo,
      details: { api_token: scriptToken },
    },
  ],
  diagram_access_given: [
    {
      person: cleo,
      subject: shopDiagram,
      details: { level: { old: null, new: "edit" } },
      concernedPerson: bea,
    },
  ],
  diagram_access_changed: [
    {
      person: cleo,
      subject: shopDiagram,
      details: {
        level: { old: "edit", new: "admin" },
        group: { id: backendGroup.id, name: "Backend" },
      },
    },
  ],
  diagram_access_removed: [
    {
      person: deletedPerson,
      subject: deletedDiagram,
      details: { level: { old: "view", new: null } },
      concernedPerson: bea,
    },
  ],
  diagram_guest_joined: [
    {
      person: gustav,
      subject: shopDiagram,
      details: { level: { old: null, new: "comment" } },
      concernedPerson: gustav,
    },
  ],
  diagram_guest_left: [
    {
      person: gustav,
      subject: shopDiagram,
      details: { level: { old: "comment", new: null } },
      concernedPerson: gustav,
    },
  ],
  diagram_invitation_created: [
    {
      person: cleo,
      subject: shopDiagram,
      details: { level: { old: null, new: "view" } },
      invitedEmail: "erin@example.com",
    },
  ],
  diagram_invitation_revoked: [
    { person: cleo, subject: shopDiagram, details: { level: { old: "view", new: null } } },
  ],
  diagram_visibility_changed: [
    {
      person: ada,
      subject: shopDiagram,
      details: { visibility: { old: "private", new: "public" } },
    },
  ],
  diagram_share_link_replaced: [{ person: ada, subject: shopDiagram }],
  diagram_version_deleted: [{ person: ada, subject: shopDiagram, concernedPerson: bea }],
  diagram_moved: [
    { person: ada, subject: shopDiagram, details: { direction: "into" } },
    { person: ada, subject: deletedDiagram, details: { direction: "out_of" } },
  ],
  diagram_deleted: [{ person: ada, subject: deletedDiagram }],
  team_log_exported: [{ person: ada, subject: team, details: { format: "csv" } }],

  signed_in: [
    { person: bea, subject: account(bea), details: { way: "password" } },
    { person: cleo, subject: account(cleo), details: { way: "provider" } },
  ],
  sign_in_failed: [
    { person: null, subject: account(ada) },
    { person: null, subject: account(bea), details: { failure: "password_sign_in_off" } },
    {
      person: null,
      subject: account(gustav),
      details: { way: "provider", failure: "account_suspended" },
    },
  ],
  signed_out_everywhere: [{ person: cleo, subject: account(cleo) }],
  password_changed: [{ person: bea, subject: account(bea) }],
  password_reset: [
    { person: cleo, subject: account(cleo), details: { way: "mail" } },
    { person: null, subject: account(bea), details: { way: "command" }, clientAddress: null },
  ],
  email_changed: [{ person: cleo, subject: account(cleo) }],
  provider_connected: [{ person: bea, subject: account(bea) }],
  provider_disconnected: [{ person: bea, subject: account(bea) }],
  account_created: [
    { person: gustav, subject: account(gustav), details: { way: "invitation" } },
    { person: bea, subject: account(bea), details: { way: "sign_up" } },
    { person: cleo, subject: account(cleo), details: { way: "provider" } },
  ],
  account_deleted: [
    { person: deletedPerson, subject: account(deletedPerson) },
    { person: ada, subject: account(deletedPerson) },
  ],
  account_invitation_created: [{ person: ada, subject: pendingInvitation }],
  account_invitation_revoked: [{ person: ada, subject: usedInvitation }],
  account_api_token_created: [
    {
      person: bea,
      subject: apiToken,
      concernedPerson: bea,
      details: { api_token: { ...scriptToken, scope: "read_write" } },
    },
  ],
  account_api_token_revoked: [
    { person: bea, subject: apiToken, concernedPerson: bea, details: { api_token: scriptToken } },
  ],
  account_ai_key_set: [{ person: bea, subject: account(bea), details: { ai_provider: "OpenAI" } }],
  account_ai_key_changed: [
    { person: bea, subject: account(bea), details: { ai_provider: "Anthropic" } },
  ],
  account_ai_key_deleted: [
    { person: bea, subject: account(bea), details: { ai_provider: "Anthropic" } },
  ],
  account_suspended: [{ person: ada, subject: account(gustav) }],
  account_unsuspended: [{ person: ada, subject: account(gustav) }],
  account_photo_removed: [{ person: ada, subject: account(gustav) }],
  account_role_changed: [
    { person: ada, subject: account(bea), details: { role: { old: "member", new: "admin" } } },
  ],
  team_deleted: [
    {
      person: ada,
      subject: { type: "team", id: previewId(11), name: null, isDeleted: true },
    },
  ],
  setting_changed: [
    {
      person: ada,
      subject: setting("sign_up_open"),
      details: { value: { old: false, new: true } },
    },
    { person: ada, subject: setting("email.password") },
    { person: ada, subject: setting("single_sign_on.client_secret") },
  ],
  instance_log_exported: [
    {
      person: ada,
      subject: { type: "instance", id: "instance", name: null, isDeleted: false },
      details: { format: "json" },
    },
  ],
};

const eventCount = 120;
const pageLength = 50;
const millisecondsBetweenEvents = 5 * 60 * 60 * 1000;

function sampleLog(log: AuditLogName["kind"]): AuditEvent[] {
  const samples = auditKindsOf(log).flatMap((kind) =>
    sampleEvents[kind].map((sample) => ({ kind, ...sample })),
  );
  const now = Date.now();
  return Array.from({ length: eventCount }, (_, position) => ({
    id: previewId(1000 + position),
    at: new Date(now - position * millisecondsBetweenEvents).toISOString(),
    details: {},
    concernedPerson: null,
    invitedEmail: null,
    clientAddress: log === "instance" ? "203.0.113.7" : null,
    ...samples[position % samples.length]!,
  }));
}

function matches(event: AuditEvent, { personId, kind, from, to }: AuditFilter): boolean {
  const people = [event.person?.id, event.subject.id, event.concernedPerson?.id];
  return (
    (personId === undefined || people.includes(personId)) &&
    (kind === undefined || event.kind === kind) &&
    (from === undefined || event.at >= from) &&
    (to === undefined || event.at < to)
  );
}

export type PreviewAuditView = "instance" | "team" | "empty" | "failed";

/** The requests of an audit log's page on the sample log, as the server would answer them. */
export function previewAuditPorts(viewName: PreviewAuditView): AuditLogPorts {
  const logKind = viewName === "instance" ? "instance" : "team";
  const events = viewName === "empty" ? [] : sampleLog(logKind);
  return {
    logKind,
    ...(logKind === "team" ? { readTeamName: async () => previewTeamName } : {}),
    readPage: async (filter, cursor) => {
      if (viewName === "failed") {
        throw new AuthRequestError({
          code: "internal",
          message: "Something went wrong on the server.",
          status: 500,
        });
      }
      const start = Number(cursor ?? 0);
      const matchingEvents = events.filter((event) => matches(event, filter));
      const end = start + pageLength;
      return {
        events: matchingEvents.slice(start, end),
        nextCursor: end < matchingEvents.length ? String(end) : null,
      };
    },
    findPeople: async (searchedName) =>
      [ada, bea, cleo, gustav].flatMap(({ id, name }) =>
        name?.toLowerCase().includes(searchedName.toLowerCase()) ? [{ id, name }] : [],
      ),
    exportAddress: (_filter, format) =>
      `data:text/plain,${encodeURIComponent(`A sample of the ${format} file`)}`,
    onSignedOut: () => {},
  };
}
