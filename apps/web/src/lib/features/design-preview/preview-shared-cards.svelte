<script lang="ts">
  // Shared with me in the design preview (TM-06.4): the app's own cards of a guest's diagrams, whose
  // menu has Leave. Nothing is asked of a server, and a reload brings them back.
  import * as Tooltip from "@dbtablesketch/ui/components/ui/tooltip/index.js";

  import { provideDashboardState } from "#lib/features/dashboard/dashboard-state.svelte.ts";
  import DiagramCard from "#lib/features/dashboard/diagram-card.svelte";
  import LeaveDiagramDialog from "#lib/features/dashboard/leave-diagram-dialog.svelte";
  import { peopleMessages } from "#lib/i18n/people-messages.ts";
  import { sharedPlace } from "#lib/storage/account-place.ts";
  import type { DashboardDiagram } from "#lib/storage/server-storage.ts";

  const now = new Date();
  const savedAt = new Date(now.getTime() - 60 * 60 * 1000).toISOString();

  function sharedDiagram(
    id: string,
    name: string,
    access: DashboardDiagram["access"],
  ): DashboardDiagram {
    return {
      id,
      name,
      description: "",
      dialect: "postgresql",
      tableCount: 12,
      editedAt: savedAt,
      createdAt: savedAt,
      thumbnailRevision: null,
      isFavorite: false,
      visibility: "private",
      access,
      folderId: null,
      revision: 1,
    };
  }

  const dashboard = provideDashboardState(
    {
      listDashboard: async () => [
        sharedDiagram("online-shop", "Online shop", "comment"),
        sharedDiagram("billing", "Billing", "view"),
      ],
      setFavorite: async () => {},
      remove: async () => {},
      leave: async () => {},
    },
    null,
  );
  void dashboard.openPlace(sharedPlace);

  let diagramToLeave = $state.raw<DashboardDiagram | null>(null);
</script>

{#if dashboard.status === "ready" && dashboard.diagrams.length === 0}
  <p class="text-sm text-muted-foreground">{peopleMessages.nothingShared}</p>
{:else}
  <Tooltip.Provider>
    <ul class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {#each dashboard.shownDiagrams as diagram (diagram.id)}
        <li>
          <DiagramCard
            {diagram}
            {now}
            onDelete={() => {}}
            onMakeCopy={() => {}}
            onLeave={(chosen) => (diagramToLeave = chosen)}
          />
        </li>
      {/each}
    </ul>
  </Tooltip.Provider>
{/if}

<LeaveDiagramDialog
  diagram={diagramToLeave}
  onClose={() => (diagramToLeave = null)}
  onLeave={async (diagram) => {
    await dashboard.leave(diagram.id);
    diagramToLeave = null;
  }}
/>
