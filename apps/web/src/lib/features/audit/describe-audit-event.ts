// What each event of the audit log says, as one sentence (SV-12.7). A kind is a line of the table below;
// a test compares the table with the server's list of kinds (crates/dbtablesketch-server/src/features/
// audit/kind.rs). An event of a later server, or one that tells less than expected, still shows.
import { defaultLevelName, defaultLevels } from "#lib/features/teams/default-levels.ts";
import { assistantSettingsMessages } from "#lib/i18n/assistant-settings-messages.ts";
import { auditMessages } from "#lib/i18n/audit-messages.ts";
import { emailMessages } from "#lib/i18n/email-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import { singleSignOnMessages } from "#lib/i18n/single-sign-on-messages.ts";
import type { AuditEvent, AuditLogName, AuditPerson } from "#lib/server-api/audit-client.ts";

const { sentences } = auditMessages;

export type AuditKind = keyof typeof auditMessages.kindNames;

type AuditKindEntry = { log: AuditLogName["kind"]; describe: (event: AuditEvent) => string };

const ofTeam = (describe: AuditKindEntry["describe"]): AuditKindEntry => ({
  log: "team",
  describe,
});
const ofInstance = (describe: AuditKindEntry["describe"]): AuditKindEntry => ({
  log: "instance",
  describe,
});

const kinds: Record<AuditKind, AuditKindEntry> = {
  member_joined: ofTeam((event) =>
    isByProvider(event)
      ? sentences.memberJoinedByProvider(subjectOf(event), newRoleOf(event))
      : sentences.memberJoined(subjectOf(event), newRoleOf(event)),
  ),
  member_role_changed: ofTeam((event) => {
    const roles = [oldRoleOf(event), newRoleOf(event)] as const;
    if (isByProvider(event)) {
      return sentences.roleChangedByProvider(subjectOf(event), ...roles);
    }
    return isAboutActor(event, event.subject.id)
      ? sentences.ownRoleChanged(actorOf(event), ...roles)
      : sentences.roleChanged(actorOf(event), subjectOf(event), ...roles);
  }),
  member_removed: ofTeam((event) =>
    sentences.memberRemoved(actorOf(event), subjectOf(event), oldRoleOf(event)),
  ),
  member_left: ofTeam((event) =>
    isByProvider(event)
      ? sentences.memberLeftByProvider(subjectOf(event), oldRoleOf(event))
      : sentences.memberLeft(subjectOf(event), oldRoleOf(event)),
  ),
  claim_value_added: ofTeam((event) =>
    sentences.claimValueAdded(actorOf(event), textOf(event.details.claim_value), newRoleOf(event)),
  ),
  claim_value_removed: ofTeam((event) =>
    sentences.claimValueRemoved(actorOf(event), textOf(event.details.claim_value)),
  ),
  invitation_created: ofTeam((event) =>
    sentences.invited(
      actorOf(event),
      event.subject.name ?? auditMessages.somebody,
      newRoleOf(event),
    ),
  ),
  invitation_revoked: ofTeam((event) =>
    sentences.invitationRevoked(actorOf(event), oldRoleOf(event)),
  ),
  team_renamed: ofTeam(({ details, ...event }) =>
    sentences.teamRenamed(actorOf(event), textOf(details.name?.old), textOf(details.name?.new)),
  ),
  group_created: ofTeam((event) =>
    sentences.groupCreated(actorOf(event), groupNameOf(event), levelName(event.details.level?.new)),
  ),
  group_changed: ofTeam(describeGroupChange),
  group_deleted: ofTeam((event) => sentences.groupDeleted(actorOf(event), groupNameOf(event))),
  group_member_added: ofTeam((event) =>
    sentences.groupMemberAdded(actorOf(event), subjectOf(event), groupNameOf(event)),
  ),
  group_member_removed: ofTeam((event) =>
    sentences.groupMemberRemoved(actorOf(event), subjectOf(event), groupNameOf(event)),
  ),
  api_token_created: ofTeam((event) =>
    sentences.teamTokenCreated(actorOf(event), tokenNameOf(event), tokenScopeOf(event)),
  ),
  api_token_revoked: ofTeam((event) =>
    isAboutActor(event, event.concernedPerson?.id)
      ? sentences.ownTeamTokenRevoked(actorOf(event), tokenNameOf(event))
      : sentences.teamTokenRevoked(actorOf(event), granteeOf(event), tokenNameOf(event)),
  ),
  diagram_access_given: ofTeam((event) => {
    const level = levelName(event.details.level?.new);
    return isAboutActor(event, event.concernedPerson?.id)
      ? sentences.ownAccessGiven(actorOf(event), subjectOf(event), level)
      : sentences.accessGiven(actorOf(event), granteeOf(event), subjectOf(event), level);
  }),
  diagram_access_changed: ofTeam((event) => {
    const levels = [
      levelName(event.details.level?.old),
      levelName(event.details.level?.new),
    ] as const;
    return isAboutActor(event, event.concernedPerson?.id)
      ? sentences.ownAccessChanged(actorOf(event), subjectOf(event), ...levels)
      : sentences.accessChanged(actorOf(event), granteeOf(event), subjectOf(event), ...levels);
  }),
  diagram_access_removed: ofTeam((event) => {
    const level = levelName(event.details.level?.old);
    return isAboutActor(event, event.concernedPerson?.id)
      ? sentences.ownAccessRemoved(actorOf(event), subjectOf(event), level)
      : sentences.accessRemoved(actorOf(event), granteeOf(event), subjectOf(event), level);
  }),
  diagram_invitation_created: ofTeam((event) =>
    sentences.guestInvited(
      actorOf(event),
      event.invitedEmail ?? auditMessages.somebody,
      subjectOf(event),
      levelName(event.details.level?.new),
    ),
  ),
  diagram_invitation_revoked: ofTeam((event) =>
    sentences.guestInvitationRevoked(actorOf(event), subjectOf(event)),
  ),
  diagram_guest_joined: ofTeam((event) =>
    sentences.guestJoined(granteeOf(event), subjectOf(event), levelName(event.details.level?.new)),
  ),
  diagram_guest_left: ofTeam((event) => sentences.guestLeft(granteeOf(event), subjectOf(event))),
  diagram_visibility_changed: ofTeam((event) =>
    sentences.visibilityChanged(
      actorOf(event),
      subjectOf(event),
      nameIn(auditMessages.visibilities, event.details.visibility?.new),
    ),
  ),
  diagram_share_link_replaced: ofTeam((event) =>
    sentences.shareLinkReplaced(actorOf(event), subjectOf(event)),
  ),
  diagram_version_deleted: ofTeam((event) =>
    sentences.versionDeleted(
      actorOf(event),
      subjectOf(event),
      // Without an author when the account was gone before the version.
      event.concernedPerson === null
        ? auditMessages.deletedAccount
        : personName(event.concernedPerson),
    ),
  ),
  diagram_moved: ofTeam((event) => {
    const diagram = event.subject.name ?? sentences.someDiagram;
    return event.details.direction === "into"
      ? sentences.diagramMovedIn(actorOf(event), diagram)
      : sentences.diagramMovedOut(actorOf(event), diagram);
  }),
  diagram_deleted: ofTeam((event) => sentences.diagramDeleted(actorOf(event))),
  team_log_exported: ofTeam(describeExport),

  signed_in: ofInstance((event) => {
    if (isByProvider(event)) {
      return sentences.signedInAtProvider(subjectOf(event));
    }
    return event.details.way === "password"
      ? sentences.signedInWithPassword(subjectOf(event))
      : sentences.signedIn(subjectOf(event));
  }),
  sign_in_failed: ofInstance((event) => {
    if (isByProvider(event) && event.details.failure === "account_suspended") {
      return sentences.suspendedAtProvider(subjectOf(event));
    }
    const describeFailure = entryOf(sentences.signInRefusedFor, event.details.failure);
    return (describeFailure ?? sentences.signInFailed)(subjectOf(event));
  }),
  signed_out_everywhere: ofInstance((event) => sentences.signedOutEverywhere(subjectOf(event))),
  password_changed: ofInstance((event) => sentences.passwordChanged(subjectOf(event))),
  password_reset: ofInstance((event) =>
    event.details.way === "mail"
      ? sentences.passwordResetByMail(subjectOf(event))
      : sentences.passwordReset(actorOf(event), subjectOf(event)),
  ),
  email_changed: ofInstance((event) => sentences.emailChanged(subjectOf(event))),
  provider_connected: ofInstance((event) => sentences.providerConnected(subjectOf(event))),
  provider_disconnected: ofInstance((event) => sentences.providerDisconnected(subjectOf(event))),
  account_created: ofInstance((event) => {
    const describeWay = entryOf(sentences.accountCreatedBy, event.details.way);
    return (describeWay ?? sentences.accountCreated)(subjectOf(event));
  }),
  account_deleted: ofInstance((event) =>
    isAboutActor(event, event.subject.id)
      ? sentences.ownAccountDeleted
      : sentences.accountDeleted(actorOf(event)),
  ),
  account_suspended: ofInstance((event) =>
    isAboutActor(event, event.subject.id)
      ? sentences.ownAccountSuspended(actorOf(event))
      : sentences.accountSuspended(actorOf(event), subjectOf(event)),
  ),
  account_unsuspended: ofInstance((event) =>
    sentences.accountUnsuspended(actorOf(event), subjectOf(event)),
  ),
  account_photo_removed: ofInstance((event) =>
    isAboutActor(event, event.subject.id)
      ? sentences.ownAccountPhotoRemoved(actorOf(event))
      : sentences.accountPhotoRemoved(actorOf(event), subjectOf(event)),
  ),
  account_role_changed: ofInstance((event) =>
    isAboutActor(event, event.subject.id)
      ? sentences.ownInstanceRoleChanged(actorOf(event), oldRoleOf(event), newRoleOf(event))
      : sentences.instanceRoleChanged(
          actorOf(event),
          subjectOf(event),
          oldRoleOf(event),
          newRoleOf(event),
        ),
  ),
  account_invitation_created: ofInstance((event) =>
    sentences.invitedToServer(actorOf(event), event.subject.name ?? auditMessages.somebody),
  ),
  account_invitation_revoked: ofInstance((event) =>
    sentences.serverInvitationRevoked(actorOf(event)),
  ),
  account_api_token_created: ofInstance((event) =>
    sentences.personalTokenCreated(actorOf(event), tokenNameOf(event), tokenScopeOf(event)),
  ),
  account_api_token_revoked: ofInstance((event) =>
    sentences.personalTokenRevoked(actorOf(event), tokenNameOf(event)),
  ),
  account_ai_key_set: ofInstance((event) =>
    sentences.ownAiKeySet(actorOf(event), aiProviderOf(event)),
  ),
  account_ai_key_changed: ofInstance((event) =>
    sentences.ownAiKeyChanged(actorOf(event), aiProviderOf(event)),
  ),
  account_ai_key_deleted: ofInstance((event) =>
    sentences.ownAiKeyDeleted(actorOf(event), aiProviderOf(event)),
  ),
  team_deleted: ofInstance((event) => sentences.teamDeleted(actorOf(event))),
  setting_changed: ofInstance((event) => {
    const { value } = event.details;
    const setting = settingName(event.subject.id);
    return value === undefined
      ? sentences.settingChanged(actorOf(event), setting)
      : sentences.settingValueChanged(
          actorOf(event),
          setting,
          settingValue(event.subject.id, value.old),
          settingValue(event.subject.id, value.new),
        );
  }),
  instance_log_exported: ofInstance(describeExport),
};

/** The kinds of events a log can have, in the order the filter lists them. */
export function auditKindsOf(log: AuditLogName["kind"]): AuditKind[] {
  return (Object.keys(kinds) as AuditKind[]).filter((kind) => kinds[kind].log === log);
}

/** What happened, in one sentence; a kind this page does not know says its own name. */
export function describeAuditEvent(event: AuditEvent): string {
  return entryOf(kinds, event.kind)?.describe(event) ?? event.kind;
}

/** The id of what the event is about when it is gone and only the id tells it from others. */
export function deletedIdOf(event: AuditEvent): string | null {
  const { type, id, isDeleted } = event.subject;
  return isDeleted && ["team", "diagram", "user"].includes(type) ? id : null;
}

/** The name a person has now, or what stands for it. */
export function personName({ name }: AuditPerson): string {
  if (name === null) {
    return auditMessages.deletedAccount;
  }
  // Accounts from before names were asked for have the empty text.
  return name === "" ? auditMessages.unnamedAccount : name;
}

function actorOf({ person }: Pick<AuditEvent, "person">): string {
  return person === null ? auditMessages.operator : personName(person);
}

/** Whether it came about at the organization's sign-in provider, and nobody did it by hand. */
function isByProvider({ details }: AuditEvent): boolean {
  return details.way === "provider";
}

function isAboutActor(event: AuditEvent, personId: string | undefined): boolean {
  return event.person !== null && event.person.id === personId;
}

const deletedNames: Record<string, string> = {
  team: auditMessages.deletedTeam,
  diagram: auditMessages.goneDiagram,
  group: auditMessages.deletedGroup,
};

function subjectOf({ subject }: AuditEvent): string {
  return subject.type === "user"
    ? personName(subject)
    : (subject.name ?? entryOf(deletedNames, subject.type) ?? subject.id);
}

/** Whose level on a diagram or API token it is about: a group with the name it had then, or a person. */
function granteeOf(event: AuditEvent): string {
  const { details, concernedPerson } = event;
  if (details.group !== undefined) {
    return details.group.name;
  }
  return concernedPerson === null ? auditMessages.somebody : personName(concernedPerson);
}

/** The group's name at the time where the event tells it, else the one it has now. */
function groupNameOf(event: AuditEvent): string {
  const { group, name } = event.details;
  const nameThen = group?.name ?? name?.new ?? name?.old;
  return typeof nameThen === "string"
    ? nameThen
    : event.subject.type === "group"
      ? subjectOf(event)
      : auditMessages.deletedGroup;
}

const tokenNameOf = ({ details }: AuditEvent) =>
  details.api_token?.name ?? auditMessages.unnamedToken;
const aiProviderOf = ({ details }: AuditEvent) =>
  details.ai_provider ?? auditMessages.unnamedProvider;
const tokenScopeOf = ({ details }: AuditEvent) =>
  nameIn(auditMessages.tokenScopes, details.api_token?.scope);

function describeGroupChange(event: AuditEvent): string {
  const { name, level } = event.details;
  const levels = [levelName(level?.old), levelName(level?.new)] as const;
  if (name === undefined) {
    return sentences.groupLevelChanged(actorOf(event), groupNameOf(event), ...levels);
  }
  const renamed = sentences.groupRenamed(actorOf(event), textOf(name.old), textOf(name.new));
  return level === undefined ? renamed : sentences.groupRenamedWithLevel(renamed, ...levels);
}

function describeExport(event: AuditEvent): string {
  return sentences.logExported(actorOf(event), textOf(event.details.format).toUpperCase());
}

const oldRoleOf = (event: AuditEvent) => nameIn(auditMessages.roles, event.details.role?.old);
const newRoleOf = (event: AuditEvent) => nameIn(auditMessages.roles, event.details.role?.new);

function levelName(level: unknown): string {
  const knownLevel = defaultLevels.find((name) => name === (level ?? null));
  return knownLevel === undefined ? textOf(level) : defaultLevelName(knownLevel);
}

const settingLabels = messages.settingsPages;

const settingNames: Record<string, string> = {
  sign_up_open: settingLabels.signUpOpenLabel,
  invitations_create_accounts: settingLabels.invitationsCreateAccountsLabel,
  playground_open: settingLabels.playgroundOpenLabel,
  playground_table_cap: settingLabels.playgroundTableCapLabel,
  snapshot_expiry: settingLabels.snapshotExpiryLabel,
  api_open: settingLabels.apiOpenLabel,
  api_requests_per_minute: settingLabels.apiRequestsPerMinuteLabel,
  mcp_anonymous: settingLabels.mcpAnonymousLabel,
  update_check: settingLabels.updateCheckModeLabel,
  audit_days: settingLabels.auditDaysLabel,
  "email.enabled": emailMessages.enabledLabel,
  "email.host": auditMessages.emailSetting(emailMessages.hostLabel),
  "email.port": auditMessages.emailSetting(emailMessages.portLabel),
  "email.security": auditMessages.emailSetting(emailMessages.securityLabel),
  "email.username": auditMessages.emailSetting(emailMessages.usernameLabel),
  "email.password": auditMessages.emailSetting(emailMessages.passwordLabel),
  "email.sender_address": auditMessages.emailSetting(emailMessages.senderAddressLabel),
  "email.sender_name": auditMessages.emailSetting(emailMessages.senderNameLabel),
  ...Object.fromEntries(
    Object.entries({
      issuer: singleSignOnMessages.issuerLabel,
      client_id: singleSignOnMessages.clientIdLabel,
      client_secret: singleSignOnMessages.clientSecretLabel,
      button_name: singleSignOnMessages.buttonNameLabel,
      sso_creates_accounts: singleSignOnMessages.createsAccountsLabel,
      required_claim: singleSignOnMessages.requiredClaimLabel,
      required_claim_value: singleSignOnMessages.requiredClaimValueLabel,
      sso_groups_claim: singleSignOnMessages.groupsClaimLabel,
      sso_session_hours: singleSignOnMessages.sessionHoursLabel,
      password_sign_in: singleSignOnMessages.passwordSignInLabel,
    }).map(([field, label]) => [
      `single_sign_on.${field}`,
      auditMessages.singleSignOnSetting(label),
    ]),
  ),
  // An event names the setting and never its value (AI-01.1).
  ...Object.fromEntries(
    Object.entries({
      enabled: assistantSettingsMessages.enabledLabel,
      kind: assistantSettingsMessages.kindLabel,
      address: assistantSettingsMessages.addressLabel,
      model: assistantSettingsMessages.modelLabel,
      key: assistantSettingsMessages.keyLabel,
      max_answer_tokens: assistantSettingsMessages.maxAnswerTokensLabel,
      reasoning_effort: assistantSettingsMessages.reasoningEffortLabel,
      messages_per_day: assistantSettingsMessages.messagesPerDayLabel,
      own_keys_allowed: assistantSettingsMessages.ownKeys.allowedLabel,
      own_key_addresses: assistantSettingsMessages.ownKeys.addressesHeading,
    }).map(([field, label]) => [`assistant.${field}`, auditMessages.assistantSetting(label)]),
  ),
};

const settingName = (key: string) => entryOf(settingNames, key) ?? key;

const updateCheckNames = {
  off: settingLabels.updateCheckOff,
  manual: settingLabels.updateCheckManual,
  daily: settingLabels.updateCheckDaily,
};

function settingValue(key: string, value: unknown): string {
  if (key === "update_check") {
    return nameIn(updateCheckNames, value);
  }
  if (key === "email.security") {
    return nameIn(emailMessages.securityNames, value);
  }
  return textOf(value);
}

/** The word for a value the server names, or the value itself when it is a new one. */
function nameIn(names: Record<string, string>, value: unknown): string {
  return (typeof value === "string" ? entryOf(names, value) : undefined) ?? textOf(value);
}

function textOf(value: unknown): string {
  if (typeof value === "boolean") {
    return value ? auditMessages.on : auditMessages.off;
  }
  if (value === null || value === undefined || value === "") {
    return auditMessages.emptyValue;
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** An entry of a table by a name from the server, never one every object has, `constructor` say. */
function entryOf<Entry>(table: Record<string, Entry>, name: string | undefined): Entry | undefined {
  return name !== undefined && Object.hasOwn(table, name) ? table[name] : undefined;
}
