<script lang="ts">
  // The audit logs in the design preview (SV-12.7): the app's own page and state on a sample log.
  import { resolve } from "$app/paths";

  import { AuditLogState } from "#lib/features/audit/audit-log-state.svelte.ts";
  import AuditLog from "#lib/features/audit/audit-log.svelte";
  import SettingsFrame from "#lib/features/settings/settings-frame.svelte";
  import { messages } from "#lib/i18n/en.ts";
  import { usersMessages } from "#lib/i18n/users-messages.ts";

  import { previewAuditPorts, type PreviewAuditView } from "./preview-audit.ts";

  let { viewName }: { viewName: PreviewAuditView } = $props();

  // The page is made anew for each state (its route's key).
  // svelte-ignore state_referenced_locally
  const openedView = viewName;
  const auditState = new AuditLogState(
    previewAuditPorts(openedView),
    messages.accountPages.unexpectedAnswer,
  );
  const isInstanceLog = auditState.logKind === "instance";

  const sections = [
    {
      href: resolve("/design-preview/teams/[[state]]", { state: "list" }),
      label: messages.teamSettings.teams,
      isCurrent: !isInstanceLog,
    },
    {
      href: resolve("/design-preview/email/[[state]]", { state: "off" }),
      label: messages.settingsPages.instance,
      isCurrent: false,
    },
    {
      href: resolve("/design-preview/users/[[state]]", { state: "few" }),
      label: usersMessages.heading,
      isCurrent: false,
    },
    {
      href: resolve("/design-preview/audit/[[state]]", { state: "instance" }),
      label: messages.settingsPages.auditLog,
      isCurrent: isInstanceLog,
    },
  ];
</script>

<SettingsFrame {sections}>
  <AuditLog
    {auditState}
    teamHref={isInstanceLog
      ? undefined
      : resolve("/design-preview/teams/[[state]]", { state: "owner" })}
  />
</SettingsFrame>
