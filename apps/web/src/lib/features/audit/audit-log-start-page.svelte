<script lang="ts">
  // An audit log on a server (SV-12.7): the instance's, /settings/audit, for its admin alone, and a
  // team's, /settings/teams/<team id>/audit, for its owners and admins. The route makes it anew for
  // another team.
  import { onMount } from "svelte";

  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";

  import { goToSignIn } from "#lib/features/settings/go-to-sign-in.ts";
  import { useSettingsSession } from "#lib/features/settings/settings-session.svelte.ts";
  import { auditMessages } from "#lib/i18n/audit-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import {
    AuditClient,
    auditExportAddress,
    type AuditLogName,
  } from "#lib/server-api/audit-client.ts";
  import { TeamsClient } from "#lib/server-api/teams-client.ts";

  import { AuditLogState } from "./audit-log-state.svelte.ts";
  import AuditLog from "./audit-log.svelte";

  /** Without a team it is the instance's log. */
  let { teamId }: { teamId?: string } = $props();

  // svelte-ignore state_referenced_locally
  const openedTeamId = teamId;
  const session = useSettingsSession();
  const auditClient = new AuditClient(messages.accountPages);
  const log: AuditLogName =
    openedTeamId === undefined ? { kind: "instance" } : { kind: "team", teamId: openedTeamId };

  const leaveInstanceLog = () => void goto(resolve("/settings/account"), { replaceState: true });

  const auditState = new AuditLogState(
    {
      logKind: log.kind,
      readPage: (filter, cursor) => auditClient.readPage(log, filter, cursor),
      findPeople: (searchedName) => auditClient.findPeople(log, searchedName),
      exportAddress: (filter, format) => auditExportAddress(log, filter, format),
      onSignedOut: () => void goToSignIn(),
      ...(openedTeamId === undefined
        ? { onForbidden: leaveInstanceLog }
        : {
            readTeamName: async () =>
              (await new TeamsClient(messages.accountPages).readTeam(openedTeamId)).name,
          }),
    },
    messages.accountPages.unexpectedAnswer,
  );

  /** Whoever is not the admin leaves before anything is asked for, as on /settings/instance. */
  const isAllowed = openedTeamId !== undefined || session.isAdmin;
  onMount(() => {
    if (!isAllowed) {
      leaveInstanceLog();
    }
  });

  const pageName = $derived(
    auditState.teamName === null
      ? auditMessages.heading
      : `${auditMessages.heading}, ${auditState.teamName}`,
  );
</script>

<svelte:head>
  <title>{pageName} | {messages.settingsPages.title} | {messages.appName}</title>
</svelte:head>

{#if isAllowed}
  <AuditLog
    {auditState}
    teamHref={openedTeamId === undefined
      ? undefined
      : resolve("/settings/teams/[teamId]", { teamId: openedTeamId })}
  />
{/if}
