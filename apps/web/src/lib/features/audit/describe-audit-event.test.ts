// What the audit log's pages say of each event (SV-12.7), and that they know every kind of the server.
import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { auditMessages } from "#lib/i18n/audit-messages.ts";
import type { AuditEvent } from "#lib/server-api/audit-client.ts";

import { auditKindsOf, deletedIdOf, describeAuditEvent } from "./describe-audit-event.ts";

const mara = { id: "mara", name: "Mara" };
const ben = { id: "ben", name: "Ben" };
const apiToken = { type: "api_token", id: "script", name: null, isDeleted: false };
const scriptToken = { name: "Schema script", scope: "read", expires_at: "2027-03-13T09:30:00Z" };
const orders = { type: "diagram", id: "orders", name: "Orders", isDeleted: false };

function eventOf(kind: string, event: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: "event",
    at: "2026-12-13T09:30:00Z",
    kind,
    person: mara,
    subject: { type: "user", ...ben, isDeleted: false },
    details: {},
    concernedPerson: null,
    invitedEmail: null,
    clientAddress: null,
    ...event,
  };
}

test("SV-12.7 the pages know every kind of the server, each in its own log", () => {
  const serverKinds = readFileSync(
    new URL(
      "../../../../../../crates/dbtablesketch-server/src/features/audit/kind.rs",
      import.meta.url,
    ),
    "utf8",
  );
  for (const log of ["team", "instance"] as const) {
    const entries = serverKinds.matchAll(new RegExp(`=> of_${log}\\(\\s*"([a-z_]+)"`, "g"));
    const names = [...entries].map(([, name]) => name);
    expect(names.length, log).toBeGreaterThan(0);
    expect(auditKindsOf(log).toSorted(), log).toEqual(names.toSorted());
  }
});

test("SV-12.7 every kind has a sentence, also when the event tells nothing beside its ids", () => {
  for (const kind of Object.keys(auditMessages.kindNames)) {
    const sentence = describeAuditEvent(eventOf(kind));
    expect(sentence, kind).not.toBe(kind);
    expect(sentence, kind).not.toMatch(/undefined|null|\[object/);
  }
});

test.each<[string, Partial<AuditEvent>, string]>([
  [
    "member_role_changed",
    { details: { role: { old: "member", new: "admin" } } },
    "Mara changed Ben's role from member to admin",
  ],
  [
    "member_role_changed",
    { person: ben, details: { role: { old: "owner", new: "admin" } } },
    "Ben changed their own role from owner to admin",
  ],
  [
    "member_joined",
    { person: ben, details: { role: { old: null, new: "member" }, way: "provider" } },
    "Ben joined the team as member through the sign-in provider",
  ],
  [
    "member_role_changed",
    { person: ben, details: { role: { old: "member", new: "admin" }, way: "provider" } },
    "The sign-in provider changed Ben's role from member to admin",
  ],
  [
    "member_left",
    { person: ben, details: { role: { old: "admin", new: null }, way: "provider" } },
    "Ben (admin) is no longer in the team, which followed the sign-in provider",
  ],
  [
    "claim_value_added",
    { details: { claim_value: "designers", role: { old: null, new: "member" } } },
    "Mara let people with designers at the sign-in provider join as member",
  ],
  [
    "claim_value_removed",
    { details: { claim_value: "designers", role: { old: "member", new: null } } },
    "Mara stopped letting people with designers at the sign-in provider join",
  ],
  [
    "sign_in_failed",
    { person: null, details: { way: "password", failure: "password_sign_in_off" } },
    "Somebody tried to sign in to the account of Ben with the right password, but only server admins can sign in with one",
  ],
  [
    "member_removed",
    {
      subject: { type: "user", id: "gone", name: null, isDeleted: true },
      details: { role: { old: "member", new: null } },
    },
    "Mara removed Deleted account (member) from the team",
  ],
  [
    "group_changed",
    {
      details: { name: { old: "Back", new: "Backend" }, level: { old: "edit", new: null } },
    },
    "Mara renamed the group Back to Backend and changed its default level from Can edit to None",
  ],
  [
    "diagram_access_given",
    { subject: orders, concernedPerson: ben, details: { level: { old: null, new: "view" } } },
    "Mara gave Ben access to Orders: Can view",
  ],
  [
    "diagram_access_given",
    { subject: orders, concernedPerson: mara, details: { level: { old: null, new: "view" } } },
    "Mara got access to Orders: Can view",
  ],
  [
    "diagram_access_changed",
    {
      subject: { ...orders, name: null, isDeleted: true },
      details: { group: { id: "backend", name: "Backend" }, level: { old: "view", new: "admin" } },
    },
    "Mara changed the access of Backend to a diagram no longer in the team from Can view to Can manage access",
  ],
  [
    "diagram_moved",
    { subject: orders, details: { direction: "into" } },
    "Mara moved Orders into the team",
  ],
  [
    "diagram_moved",
    { subject: { ...orders, name: null, isDeleted: true }, details: { direction: "out_of" } },
    "Mara moved a diagram out of the team",
  ],
  [
    "setting_changed",
    {
      subject: { type: "setting", id: "playground_table_cap", name: null, isDeleted: false },
      details: { value: { old: null, new: 20 } },
    },
    "Mara changed the setting Tables per playground diagram from nothing to 20",
  ],
  [
    "setting_changed",
    { subject: { type: "setting", id: "email.password", name: null, isDeleted: false } },
    "Mara changed the setting Email, Password",
  ],
  [
    "setting_changed",
    {
      subject: {
        type: "setting",
        id: "single_sign_on.password_sign_in",
        name: null,
        isDeleted: false,
      },
    },
    "Mara changed the setting Single sign-on, Sign in with a password",
  ],
  [
    "setting_changed",
    { subject: { type: "setting", id: "assistant.key", name: null, isDeleted: false } },
    "Mara changed the setting Assistant, Key",
  ],
  [
    "setting_changed",
    {
      subject: {
        type: "setting",
        id: "assistant.own_keys_allowed",
        name: null,
        isDeleted: false,
      },
    },
    "Mara changed the setting Assistant, People can use their own key",
  ],
  [
    "signed_in",
    { person: ben, details: { way: "provider" } },
    "Ben signed in at the sign-in provider",
  ],
  [
    "sign_in_failed",
    { person: null, details: { way: "provider", failure: "account_suspended" } },
    "Somebody signed in at the sign-in provider to the suspended account of Ben and was not let in",
  ],
  [
    "account_created",
    { person: ben, details: { way: "provider" } },
    "Ben got an account by signing in at the sign-in provider",
  ],
  [
    "password_reset",
    { person: null, details: { way: "command" } },
    "The operator of the server reset the password of Ben",
  ],
  [
    "sign_in_failed",
    { person: null },
    "Somebody tried to sign in to the account of Ben with a wrong password",
  ],
  [
    "sign_in_failed",
    { person: null, details: { way: "password", failure: "account_suspended" } },
    "Somebody tried to sign in to the suspended account of Ben with the right password",
  ],
  [
    "api_token_created",
    { subject: apiToken, concernedPerson: mara, details: { api_token: scriptToken } },
    "Mara made the API token Schema script for the team: read only",
  ],
  [
    "api_token_revoked",
    { subject: apiToken, concernedPerson: ben, details: { api_token: scriptToken } },
    "Mara revoked the API token Schema script of Ben for the team",
  ],
  [
    "api_token_revoked",
    { subject: apiToken, concernedPerson: mara, details: { api_token: scriptToken } },
    "Mara revoked their own API token Schema script for the team",
  ],
  [
    "account_api_token_created",
    {
      subject: apiToken,
      concernedPerson: mara,
      details: { api_token: { ...scriptToken, scope: "read_write" } },
    },
    "Mara made the API token Schema script for their own diagrams: read and write",
  ],
  [
    "account_api_token_revoked",
    { subject: apiToken, concernedPerson: mara, details: { api_token: scriptToken } },
    "Mara revoked the API token Schema script for their own diagrams",
  ],
  [
    "account_ai_key_set",
    { subject: { type: "user", ...mara, isDeleted: false }, details: { ai_provider: "OpenAI" } },
    "Mara added an AI key of their own for OpenAI",
  ],
  [
    "account_ai_key_changed",
    { subject: { type: "user", ...mara, isDeleted: false }, details: { ai_provider: "Anthropic" } },
    "Mara changed their own AI key for Anthropic",
  ],
  [
    "account_ai_key_deleted",
    { subject: { type: "user", ...mara, isDeleted: false }, details: {} },
    "Mara deleted their own AI key for an unknown provider",
  ],
  ["account_suspended", {}, "Mara suspended the account of Ben"],
  ["account_unsuspended", {}, "Mara ended the suspension of the account of Ben"],
  ["account_photo_removed", {}, "Mara removed the photo of Ben"],
  [
    "account_photo_removed",
    { subject: { type: "user", ...mara, isDeleted: false } },
    "Mara removed their own photo as an admin",
  ],
  [
    "account_role_changed",
    { details: { role: { old: "member", new: "admin" } } },
    "Mara changed Ben's role on this server from member to admin",
  ],
  ["account_deleted", {}, "Mara deleted the account of somebody else"],
  [
    "account_invitation_created",
    { subject: { type: "invitation", id: "sent", name: "dan@example.com", isDeleted: false } },
    "Mara invited dan@example.com to create an account",
  ],
  [
    "account_invitation_revoked",
    { subject: { type: "invitation", id: "sent", name: null, isDeleted: true } },
    "Mara revoked an invitation to create an account",
  ],
])("SV-12.7 %s with %j reads as a sentence", (kind, event, sentence) => {
  expect(describeAuditEvent(eventOf(kind, event))).toBe(sentence);
});

test("SV-12.7 a kind or a value of a later server shows as it is", () => {
  expect(describeAuditEvent(eventOf("team_painted"))).toBe("team_painted");
  expect(describeAuditEvent(eventOf("constructor"))).toBe("constructor");
  const role = { old: "member", new: "auditor" };
  expect(describeAuditEvent(eventOf("member_role_changed", { details: { role } }))).toBe(
    "Mara changed Ben's role from member to auditor",
  );
});

test("SV-12.5 a deleted team is told by its id alone", () => {
  const subject = { type: "team", id: "shop", name: null, isDeleted: true };
  const event = eventOf("team_deleted", { subject });
  expect(describeAuditEvent(event)).toBe("Mara deleted a team");
  expect(deletedIdOf(event)).toBe("shop");
  expect(deletedIdOf(eventOf("signed_in"))).toBeNull();
});
